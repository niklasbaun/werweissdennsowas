import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    collection,
    getDoc,
    limit,
    onSnapshot,
    orderBy,
    query
} from 'firebase/firestore';
import { db, ARTIFACT_ID, auth } from '../hooks/firebaseConfig.js';
import { getPeriodKeys } from '../utils/dateUtils.js';
import { groupRef, loadGroups, userRef } from '../utils/groups.js';

const periods = [
    { id: 'all', label: 'Gesamt' },
    { id: 'week', label: 'Diese Woche' },
    { id: 'month', label: 'Dieser Monat' },
    { id: 'year', label: 'Dieses Jahr' }
];

// Field holding a user's score for the period: "score" for all time,
// otherwise an entry of the `scores` map, e.g. "scores.m2026_12"
function scoreField(period) {
    return period === 'all' ? 'score' : `scores.${getPeriodKeys()[period]}`;
}

function scoreOf(userData, period) {
    if (period === 'all') return userData.score || 0;
    return userData.scores?.[getPeriodKeys()[period]] || 0;
}

const pillClass = (selected) => `shrink-0 rounded-full px-4 py-2 text-sm font-bold transition-colors ${
    selected
        ? 'bg-blue-600 text-white'
        : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white'
}`;

export default function LeaderboardPage() {
    const uid = auth.currentUser?.uid;
    const [users, setUsers] = useState([]);
    const [period, setPeriod] = useState('all');
    const [scope, setScope] = useState('all'); // 'all' or a group's invite code
    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const navigate = useNavigate();

    // The user's groups, for the group picker
    useEffect(() => {
        if (!uid) return;
        getDoc(userRef(uid))
            .then(snap => loadGroups(snap.data()?.groups ?? []))
            .then(setGroups)
            .catch(err => console.error('Gruppen konnten nicht geladen werden:', err));
    }, [uid]);

    useEffect(() => {
        if (!db) return;

        let active = true;
        setLoading(true);
        setError('');

        const fail = (err) => {
            console.error('🔥 LEADERBOARD ERROR:', err);
            if (active) {
                setError('Die Rangliste konnte nicht geladen werden.');
                setLoading(false);
            }
        };

        // Everyone: let Firestore return the top 10 for the period's score field
        if (scope === 'all') {
            const usersRef = collection(db, 'artifacts', ARTIFACT_ID, 'public', 'data', 'users');
            const q = query(usersRef, orderBy(scoreField(period), 'desc'), limit(10));
            const unsubscribe = onSnapshot(
                q,
                (snapshot) => {
                    setUsers(snapshot.docs.map(userDoc => ({
                        id: userDoc.id,
                        displayName: userDoc.data().displayName,
                        score: scoreOf(userDoc.data(), period)
                    })));
                    setLoading(false);
                },
                fail
            );
            return () => {
                active = false;
                unsubscribe();
            };
        }

        // A group: load all members and rank them, including members with 0 points
        const unsubscribe = onSnapshot(
            groupRef(scope),
            async (groupSnap) => {
                try {
                    const members = groupSnap.data()?.members ?? [];
                    const memberSnaps = await Promise.all(members.map(memberId => getDoc(userRef(memberId))));
                    const ranked = memberSnaps
                        .filter(snap => snap.exists())
                        .map(snap => ({
                            id: snap.id,
                            displayName: snap.data().displayName,
                            score: scoreOf(snap.data(), period)
                        }))
                        .sort((a, b) => b.score - a.score);
                    if (active) {
                        setUsers(ranked);
                        setLoading(false);
                    }
                } catch (err) {
                    fail(err);
                }
            },
            fail
        );

        return () => {
            active = false;
            unsubscribe();
        };
    }, [period, scope]);

    const scopeLabel = scope === 'all' ? 'Alle Spieler' : groups.find(g => g.code === scope)?.name;
    const periodLabel = periods.find(option => option.id === period)?.label;

    return (
        <div className="min-h-screen w-full flex flex-col items-center pt-8 px-4 pb-10 bg-slate-950">
            <div className="w-full max-w-lg fade-in">
                <div className="flex justify-between items-center mb-6 w-full">
                    <button
                        onClick={() => navigate('/question')}
                        className="flex items-center gap-2 text-sm font-bold text-slate-400 hover:text-white transition-colors bg-slate-900/50 hover:bg-slate-800 px-4 py-2 rounded-full border border-slate-700/50"
                    >
                        <span>⬅</span> Zurück
                    </button>

                    <button
                        onClick={() => navigate('/settings')}
                        className="flex items-center justify-center text-lg text-slate-400 hover:text-white transition-colors bg-slate-900/50 hover:bg-slate-800 w-10 h-10 rounded-full border border-slate-700/50 shadow-sm"
                        title="Einstellungen"
                    >
                        ⚙️
                    </button>
                </div>

                {/* Group picker: only shown once the user is in a group */}
                {groups.length > 0 && (
                    <div className="flex gap-2 overflow-x-auto mb-2 p-1">
                        <button onClick={() => setScope('all')} aria-pressed={scope === 'all'} className={pillClass(scope === 'all')}>
                            🌍 Alle
                        </button>
                        {groups.map(group => (
                            <button
                                key={group.code}
                                onClick={() => setScope(group.code)}
                                aria-pressed={scope === group.code}
                                className={pillClass(scope === group.code)}
                            >
                                👥 {group.name}
                            </button>
                        ))}
                    </div>
                )}

                <div className="flex gap-2 overflow-x-auto mb-4 p-1">
                    {periods.map(({ id, label }) => (
                        <button key={id} onClick={() => setPeriod(id)} aria-pressed={period === id} className={pillClass(period === id)}>
                            {label}
                        </button>
                    ))}
                </div>

                {loading ? (
                    <div className="text-slate-500 text-center mt-20">Loading...</div>
                ) : error ? (
                    <div className="text-rose-400 text-center mt-20">{error}</div>
                ) : (
                    <div className="bg-slate-800 rounded-2xl overflow-hidden border border-slate-700 shadow-xl">
                        <div className="p-6 border-b border-slate-700/50 bg-slate-800/50">
                            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                                🏆 {scope === 'all' ? 'Top Spieler' : scopeLabel}
                            </h2>
                            <p className="text-sm text-slate-400 mt-1">
                                {scope === 'all' ? periodLabel : `${periodLabel} · ${users.length} ${users.length === 1 ? 'Mitglied' : 'Mitglieder'}`}
                            </p>
                        </div>

                        <table className="w-full text-left">
                            <thead className="bg-slate-900/80 text-xs text-slate-400 uppercase font-semibold">
                                <tr>
                                    <th className="px-6 py-4">Rang</th>
                                    <th className="px-6 py-4">Spieler</th>
                                    <th className="px-6 py-4 text-right">Punkte</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-700/50">
                                {users.map((user, index) => (
                                    <tr
                                        key={user.id}
                                        className={`transition-colors ${user.id === uid ? 'bg-blue-500/10' : 'hover:bg-white/5'}`}
                                    >
                                        <td className="px-6 py-4 text-lg">
                                            {index === 0 && '🥇'}
                                            {index === 1 && '🥈'}
                                            {index === 2 && '🥉'}
                                            {index > 2 && <span className="text-slate-500 font-mono text-sm">#{index + 1}</span>}
                                        </td>
                                        <td className="px-6 py-4 font-medium text-white">
                                            {user.displayName || 'Anonymous'}
                                            {user.id === uid && <span className="ml-2 text-xs text-blue-400">(Du)</span>}
                                        </td>
                                        <td className="px-6 py-4 text-right font-bold text-emerald-400">
                                            {user.score}
                                        </td>
                                    </tr>
                                ))}
                                {users.length === 0 && (
                                    <tr>
                                        <td colSpan="3" className="px-6 py-8 text-center text-slate-500">
                                            Noch keine Spieler in diesem Zeitraum
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
