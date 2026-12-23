const functions = require("firebase-functions");
const admin = require("firebase-admin");
const crypto = require("crypto");
const cors = require("cors")({ origin: true });

admin.initializeApp();
const db = admin.firestore();

// --- CONSTANTS ---
const SYSTEM_AVATAR = `data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3e%3cdefs%3e%3clinearGradient id='g' x1='0' y1='1' x2='1' y2='0'%3e%3cstop offset='0%25' stop-color='%236b21a8'/%3e%3cstop offset='50%25' stop-color='%23be185d'/%3e%3cstop offset='100%25' stop-color='%23f97316'/%3e%3c/linearGradient%3e%3c/defs%3e%3cg stroke='url(%23g)' stroke-width='10' fill='none' stroke-linecap='round'%3e%3cellipse cx='50' cy='50' rx='40' ry='20' transform='rotate(30 50 50)'/%3e%3cellipse cx='50' cy='50' rx='40' ry='20' transform='rotate(-30 50 50)'/%3e%3cellipse cx='50' cy='50' rx='20' ry='40' transform='rotate(60 50 50)'/%3e%3cellipse cx='50' cy='50' rx='20' ry='40' transform='rotate(-60 50 50)'/%3e%3c/g%3e%3c/svg%3e`;

const DONE_STATUS_NAMES = new Set(['done', 'complete', 'closed', 'archived', 'launched', 'leased', 'sold']);

// --- HELPERS ---

const toDate = (val) => {
    if (!val) return new Date(0);
    if (typeof val.toDate === 'function') return val.toDate();
    if (val && typeof val === 'object' && val.seconds !== undefined) {
        return new Date(val.seconds * 1000 + (val.nanoseconds || 0) / 1000000);
    }
    const d = new Date(val);
    return isNaN(d.getTime()) ? new Date(0) : d;
};

const chunkArray = (arr, size) => {
    return Array.from({ length: Math.ceil(arr.length / size) }, (_, i) =>
        arr.slice(i * size, i * size + size)
    );
};

/**
 * Prevents SSRF abuse by requiring HTTPS and blocking localhost / private / metadata IP hosts.
 */
function isSafeWebhookUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return false;
    let parsed;
    try {
        parsed = new URL(rawUrl);
    } catch {
        return false;
    }
    if (parsed.protocol !== 'https:') return false;

    const host = parsed.hostname.toLowerCase();
    if (
        host === 'localhost' ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        host === 'metadata.google.internal' ||
        host === '::1' ||
        host.startsWith('fc') ||
        host.startsWith('fd') ||
        host.startsWith('fe80')
    ) {
        return false;
    }

    // Block IPv4 loopback, RFC1918 private, and link-local ranges (e.g. 169.254.169.254)
    const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4Match) {
        const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
        if (
            a === 10 ||
            a === 127 ||
            a === 0 ||
            (a === 169 && b === 254) ||
            (a === 172 && b >= 16 && b <= 31) ||
            (a === 192 && b === 168)
        ) {
            return false;
        }
    }

    return true;
}

/**
 * Verifies shared secret for inbound automation webhooks (set WEBHOOK_SECRET in Functions env).
 */
function verifyWebhookSecret(req) {
    const expected = process.env.WEBHOOK_SECRET;
    if (!expected) {
        return { ok: false, status: 503, message: 'Inbound webhook secret is not configured on server.' };
    }
    const provided = String(req.headers['x-webhook-secret'] || req.query.secret || '');
    const expectedBuf = Buffer.from(expected, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');
    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
        return { ok: false, status: 401, message: 'Unauthorized: invalid webhook secret.' };
    }
    return { ok: true };
}

/**
 * Verifies a Firebase Auth Bearer ID token on HTTP endpoints.
 */
async function verifyBearerToken(req) {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    if (!token) return null;
    try {
        return await admin.auth().verifyIdToken(token);
    } catch {
        return null;
    }
}

async function sendWebhook(url, payload) {
    if (!isSafeWebhookUrl(url)) {
        throw new Error('Blocked unsafe or non-HTTPS webhook URL.');
    }
    const fetchFn = typeof fetch === 'function' ? fetch : (typeof globalThis !== 'undefined' && globalThis.fetch);
    if (typeof fetchFn !== 'function') {
        throw new Error("Fetch API is not available in this environment.");
    }

    const response = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        const text = await response.text();
        throw new Error(`Webhook failed with status ${response.status}: ${text}`);
    }
    return response;
}

/**
 * Batch-fetches specific documents by ID without scanning whole collections.
 */
async function fetchDocsByIds(collectionName, ids) {
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    const map = new Map();
    if (uniqueIds.length === 0) return map;

    const refs = uniqueIds.map(id => db.collection(collectionName).doc(id));
    for (const chunk of chunkArray(refs, 100)) {
        const docs = await db.getAll(...chunk);
        docs.forEach(doc => {
            if (doc.exists) map.set(doc.id, doc.data());
        });
    }
    return map;
}

// --- CORE LOGIC: DAILY SUMMARIES ---

async function processDailySummaries(specificTeamId = null) {
    console.log(`[DAILY_SUMMARY] Starting process. Specific team: ${specificTeamId || 'All'}`);

    try {
        let teamsToProcess = [];
        if (specificTeamId) {
            const teamDoc = await db.collection("teams").doc(specificTeamId).get();
            if (teamDoc.exists) {
                teamsToProcess.push({ id: teamDoc.id, ...teamDoc.data() });
            }
        } else {
            // Only query teams that have a webhook configured
            const teamsSnap = await db.collection("teams")
                .where("dailySummaryWebhook", ">=", "https://")
                .get();
            teamsToProcess = teamsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        }

        const activeTeams = teamsToProcess.filter(t =>
            isSafeWebhookUrl(t.dailySummaryWebhook) &&
            Array.isArray(t.memberIds) &&
            t.memberIds.length > 0
        );

        console.log(`[DAILY_SUMMARY] Found ${activeTeams.length} teams with valid webhooks.`);
        if (activeTeams.length === 0) return { success: true, message: "No teams to process." };

        // Fetch ONLY the users belonging to active teams (instead of scanning entire users collection)
        const allMemberIds = activeTeams.flatMap(t => t.memberIds);
        const usersMap = await fetchDocsByIds("users", allMemberIds);

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const nextWeek = new Date(today);
        nextWeek.setDate(today.getDate() + 7);
        nextWeek.setHours(23, 59, 59, 999);

        const projectsCache = new Map();
        const teamResults = [];

        for (const team of activeTeams) {
            try {
                const memberChunks = chunkArray(team.memberIds, 10);
                const taskSnaps = await Promise.all(
                    memberChunks.map(ids =>
                        db.collection("tasks").where("assigneeIds", "array-contains-any", ids).get()
                    )
                );

                const teamTasks = [];
                const seenTaskIds = new Set();
                const neededProjectIds = [];

                taskSnaps.forEach(snap => {
                    snap.forEach(doc => {
                        if (!seenTaskIds.has(doc.id)) {
                            const data = doc.data();
                            if (!data.isCompleted) {
                                teamTasks.push({ id: doc.id, ...data });
                                if (data.projectId && !projectsCache.has(data.projectId)) {
                                    neededProjectIds.push(data.projectId);
                                }
                            }
                            seenTaskIds.add(doc.id);
                        }
                    });
                });

                // Fetch ONLY projects referenced by this team's active tasks
                if (neededProjectIds.length > 0) {
                    const fetchedProjects = await fetchDocsByIds("projects", neededProjectIds);
                    fetchedProjects.forEach((data, pid) => {
                        const doneIds = (data.workflow || [])
                            .filter(s => s && DONE_STATUS_NAMES.has((s.name || '').toLowerCase()))
                            .map(s => s.id);
                        projectsCache.set(pid, {
                            name: data.name || 'Unnamed Project',
                            doneStatusIds: new Set(doneIds)
                        });
                    });
                }

                const memberSummaries = [];

                for (const memberId of team.memberIds) {
                    const member = usersMap.get(memberId);
                    if (!member) continue;

                    const tasks = teamTasks.filter(t => (t.assigneeIds || []).includes(memberId));
                    const overdue = [];
                    const dueToday = [];
                    const dueSoon = [];

                    tasks.forEach(task => {
                        const project = projectsCache.get(task.projectId);
                        if (!project) return;
                        if (project.doneStatusIds.has(task.statusId || task.status)) return;

                        const relevantDate = task.dueDate || task.targetDate || task.eventDate;
                        if (!relevantDate) return;

                        const dueDate = toDate(relevantDate);
                        dueDate.setHours(0, 0, 0, 0);

                        const taskInfo = {
                            title: task.title,
                            project: project.name,
                            dueDate: dueDate.toLocaleDateString(),
                            priority: task.priority,
                            type: task.dueDate ? 'Due' : (task.targetDate ? 'Target' : 'Event')
                        };

                        if (dueDate < today) overdue.push(taskInfo);
                        else if (dueDate.getTime() === today.getTime()) dueToday.push(taskInfo);
                        else if (dueDate > today && dueDate <= nextWeek) dueSoon.push(taskInfo);
                    });

                    if (overdue.length > 0 || dueToday.length > 0 || dueSoon.length > 0) {
                        memberSummaries.push({ name: member.name, overdue, dueToday, dueSoon });
                    }
                }

                if (memberSummaries.length === 0) {
                    teamResults.push({ teamId: team.id, status: 'skipped', reason: 'no tasks' });
                    continue;
                }

                let text = `🌅 *Daily Briefing: ${team.name}*\n\n`;
                memberSummaries.forEach(m => {
                    text += `👤 *${m.name}*\n`;
                    if (m.overdue.length > 0) {
                        text += `  🚨 ${m.overdue.length} Overdue\n`;
                        m.overdue.forEach(t => text += `    • ${t.title} (${t.project}) - ${t.type}: ${t.dueDate}\n`);
                    }
                    if (m.dueToday.length > 0) {
                        text += `  📅 ${m.dueToday.length} Due Today\n`;
                        m.dueToday.forEach(t => text += `    • ${t.title} (${t.project}) - ${t.type}: ${t.dueDate}\n`);
                    }
                    if (m.dueSoon.length > 0) {
                        text += `  🔜 ${m.dueSoon.length} Due Next 7 Days\n`;
                        m.dueSoon.forEach(t => text += `    • ${t.title} (${t.project}) - ${t.type}: ${t.dueDate}\n`);
                    }
                    text += `\n`;
                });

                await sendWebhook(team.dailySummaryWebhook, { text: text.trim() });
                teamResults.push({ teamId: team.id, status: 'success' });

            } catch (err) {
                console.error(`[DAILY_SUMMARY] Error processing team ${team.id}:`, err);
                teamResults.push({ teamId: team.id, status: 'error', error: err.message });
            }
        }

        return { success: true, results: teamResults };

    } catch (error) {
        console.error("[DAILY_SUMMARY] Fatal error:", error);
        throw new functions.https.HttpsError('internal', `Daily summary failed: ${error.message}`);
    }
}

// --- EXPORTED FUNCTIONS ---

// 1. Scheduled Daily Summary
exports.sendDailySummaryToWebhook = functions.runWith({ timeoutSeconds: 300 }).pubsub.schedule("every day 09:00")
    .timeZone("America/Toronto")
    .onRun(async () => {
        return await processDailySummaries();
    });

// 2. Manual Daily Summary Trigger (Authenticated team members only)
exports.triggerDailySummaryManually = functions.runWith({ timeoutSeconds: 300 }).https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Authentication required.');
    }
    if (!data || !data.teamId || typeof data.teamId !== 'string') {
        throw new functions.https.HttpsError('invalid-argument', 'Missing or invalid teamId.');
    }

    const teamDoc = await db.collection('teams').doc(data.teamId).get();
    if (!teamDoc.exists) {
        throw new functions.https.HttpsError('not-found', 'Team not found.');
    }
    const memberIds = teamDoc.data().memberIds || [];
    if (!memberIds.includes(context.auth.uid)) {
        throw new functions.https.HttpsError('permission-denied', 'You must be a member of this team.');
    }

    return await processDailySummaries(data.teamId);
});

// 3. Recurring Tasks Generator (No longer writes duplicate audit logs back to the updated task!)
exports.onTaskUpdate = functions.firestore.document('tasks/{taskId}').onUpdate(async (change, context) => {
    const before = change.before.data();
    const after = change.after.data();
    const taskId = context.params.taskId;

    if (before.status === after.status) return null;
    if (!after.recurrence || after.recurrence === 'none') return null;

    const isNowDone = Boolean(after.isCompleted) || DONE_STATUS_NAMES.has((after.status || '').toLowerCase());
    const wasNotDone = !Boolean(before.isCompleted) && !DONE_STATUS_NAMES.has((before.status || '').toLowerCase());

    if (!isNowDone || !wasNotDone) return null;

    console.log(`[RECURRENCE] Task ${taskId} completed. Creating next occurrence...`);

    let firstStatusId = 'todo';
    if (after.projectId) {
        const projDoc = await db.collection('projects').doc(after.projectId).get();
        if (projDoc.exists && Array.isArray(projDoc.data().workflow) && projDoc.data().workflow.length > 0) {
            firstStatusId = projDoc.data().workflow[0].id;
        }
    }

    const calculateNextDate = (dateVal, recurrence) => {
        if (!dateVal) return null;
        const date = toDate(dateVal);
        if (recurrence === 'daily') date.setDate(date.getDate() + 1);
        else if (recurrence === 'weekly') date.setDate(date.getDate() + 7);
        else if (recurrence === 'monthly') date.setMonth(date.getMonth() + 1);
        return date;
    };

    const nextTask = {
        ...after,
        status: firstStatusId,
        isCompleted: false,
        auditTrail: [],
        comments: [],
        subtasks: (after.subtasks || []).map(s => ({ ...s, isCompleted: false })),
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    delete nextTask.id;

    if (after.startDate) nextTask.startDate = calculateNextDate(after.startDate, after.recurrence);
    if (after.dueDate) nextTask.dueDate = calculateNextDate(after.dueDate, after.recurrence);
    if (after.targetDate) nextTask.targetDate = calculateNextDate(after.targetDate, after.recurrence);
    if (after.eventDate) nextTask.eventDate = calculateNextDate(after.eventDate, after.recurrence);

    await db.collection('tasks').add(nextTask);
    return null;
});

// 4. Email Ingestion (Secret-protected)
exports.processIncomingEmail = functions.https.onRequest((req, res) => {
    cors(req, res, async () => {
        if (req.method !== 'POST') return res.status(405).send('Method Not Allowed');
        const authCheck = verifyWebhookSecret(req);
        if (!authCheck.ok) return res.status(authCheck.status).send(authCheck.message);

        try {
            const { sender, recipient, subject, body } = req.body || {};
            if (typeof recipient !== 'string' || typeof subject !== 'string') {
                return res.status(400).send('Invalid email payload');
            }
            const projectMatch = recipient.match(/project-([^@]+)@/);
            if (!projectMatch) return res.status(200).send('Ignored');

            const projectId = projectMatch[1];
            const projectDoc = await db.collection('projects').doc(projectId).get();
            if (!projectDoc.exists) return res.status(404).send('Project not found');

            const projectData = projectDoc.data();
            const defaultStatus = projectData.workflow?.[0]?.id || 'backlog';

            await db.collection('tasks').add({
                projectId,
                title: subject.slice(0, 200),
                description: typeof body === 'string' ? body : '',
                status: defaultStatus,
                priority: 'Medium',
                assigneeIds: [],
                memberIds: projectData.memberIds || [],
                reporterId: 'email-system',
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                dueDate: new Date(),
                startDate: new Date(),
                order: Date.now(),
                subtasks: [],
                comments: [],
                attachments: [],
                auditTrail: [{
                    id: Date.now().toString(),
                    user: { id: 'system', name: 'Email', avatarUrl: SYSTEM_AVATAR },
                    action: 'Created via Email',
                    details: `From: ${sender || 'Unknown'}`,
                    timestamp: new Date().toISOString()
                }]
            });

            res.status(200).send('Task created');
        } catch (error) {
            console.error('Email error:', error);
            res.status(500).send('Internal Error');
        }
    });
});

// 5. Generic Automation Webhook (Secret-protected)
exports.handleGenericWebhook = functions.https.onRequest((req, res) => {
    cors(req, res, async () => {
        if (req.method !== 'POST') return res.status(405).send('Method Not Allowed');
        const authCheck = verifyWebhookSecret(req);
        if (!authCheck.ok) return res.status(authCheck.status).send(authCheck.message);

        try {
            const projectId = req.body?.projectId || req.query?.projectId;
            const { title, description, priority, status } = req.body || {};
            if (!projectId || !title) return res.status(400).send('Missing required fields');

            const projectDoc = await db.collection('projects').doc(String(projectId)).get();
            if (!projectDoc.exists) return res.status(404).send('Project not found');

            const projectData = projectDoc.data();
            const defaultStatus = projectData.workflow?.[0]?.id || 'backlog';

            await db.collection('tasks').add({
                projectId: String(projectId),
                title: String(title).slice(0, 200),
                description: typeof description === 'string' ? description : '',
                status: status || defaultStatus,
                priority: ['Low', 'Medium', 'High'].includes(priority) ? priority : 'Medium',
                assigneeIds: [],
                memberIds: projectData.memberIds || [],
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                dueDate: new Date(),
                startDate: new Date(),
                order: Date.now(),
                subtasks: [],
                comments: [],
                attachments: [],
                auditTrail: [],
                reporterId: 'webhook'
            });

            res.status(200).json({ success: true });
        } catch (error) {
            console.error('Webhook error:', error);
            res.status(500).send('Internal Error');
        }
    });
});

// 6. Google Chat Integration (Selective: skips noisy reorders/subtask/audit edits before reading project doc!)
exports.notifyGoogleChat = functions.firestore.document("tasks/{taskId}").onWrite(async (change, context) => {
    const before = change.before.exists ? change.before.data() : null;
    const after = change.after.exists ? change.after.data() : null;
    if (!after || !after.projectId) return null;

    const isCreated = !before;
    const statusChanged = before && before.status !== after.status;
    const priorityEscalated = before && before.priority !== after.priority && after.priority === 'High';

    // Early exit saves a Firestore project read on every card drag, subtask toggle, or minor edit
    if (!isCreated && !statusChanged && !priorityEscalated) {
        return null;
    }

    const projectDoc = await db.collection("projects").doc(after.projectId).get();
    if (!projectDoc.exists) return null;

    const webhookUrl = projectDoc.data().integrations?.googleChatWebhook;
    if (!webhookUrl || !isSafeWebhookUrl(webhookUrl)) return null;

    const title = isCreated
        ? "New Task Created"
        : statusChanged
            ? "Task Status Changed"
            : "Task Priority Escalated";
    const text = `<b>${after.title}</b>\nProject: ${projectDoc.data().name}\nStatus: ${after.status}`;

    try {
        await sendWebhook(webhookUrl, {
            cardsV2: [{
                cardId: `task-${context.params.taskId}`,
                card: {
                    header: { title, subtitle: projectDoc.data().name },
                    sections: [{ widgets: [{ textParagraph: { text } }] }]
                }
            }]
        });
    } catch (error) {
        console.error("Google Chat error:", error);
    }
    return null;
});

// 7. Authenticated, SSRF-safe Proxy for testing webhooks
exports.testWebhook = functions.https.onRequest((req, res) => {
    cors(req, res, async () => {
        if (req.method !== 'POST') return res.status(405).send('Method Not Allowed');

        const decodedUser = await verifyBearerToken(req);
        if (!decodedUser) {
            return res.status(401).send('Unauthorized: Firebase Auth Bearer token required.');
        }

        const { url, payload } = req.body || {};
        if (!isSafeWebhookUrl(url)) {
            return res.status(400).send('Invalid or disallowed webhook URL (HTTPS public host required).');
        }

        try {
            const response = await sendWebhook(url, payload || {});
            const text = await response.text();
            res.status(response.status).send(text);
        } catch (error) {
            res.status(500).send(error.message);
        }
    });
});
