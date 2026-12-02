import React, { useEffect, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { auth } from '../hooks/firebaseConfig.js';
import { createGroup, joinGroup, leaveGroup, loadGroups, userRef } from '../utils/groups.js';

const inputClass = 'flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg p-3 text-white focus:outline-none focus:border-blue-500 transition-all';
const buttonClass = 'shrink-0 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white font-bold px-4 rounded-lg transition-all';

export default function GroupsSection() {
    const uid = auth.currentUser?.uid;
    const [groups, setGroups] = useState([]);
    const [loadingGroups, setLoadingGroups] = useState(true);
    const [newName, setNewName] = useState('');
    const [joinCode, setJoinCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [copied, setCopied] = useState('');

    // Follow the user's list of group codes and load each group's name
    useEffect(() => {
        if (!uid) return;
        let active = true;
        const unsubscribe = onSnapshot(userRef(uid), async (snap) => {
            try {
                const loaded = await loadGroups(snap.data()?.groups ?? []);
                if (active) setGroups(loaded);
            } catch (err) {
                console.error('Gruppen konnten nicht geladen werden:', err);
                if (active) setError('Deine Gruppen konnten nicht geladen werden.');
            } finally {
                if (active) setLoadingGroups(false);
            }
        });
        return () => { active = false; unsubscribe(); };
    }, [uid]);

    const run = async (action) => {
        setError('');
        setMessage('');
        setBusy(true);
        try {
            await action();
        } catch (err) {
            console.error(err);
            setError(err.code === 'permission-denied'
                ? 'Keine Berechtigung (Datenbank-Regeln prüfen).'
                : err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleCreate = (e) => {
        e.preventDefault();
        run(async () => {
            const code = await createGroup(uid, newName);
            setNewName('');
            setMessage(`Gruppe erstellt! Teile den Code ${code} mit deinen Freunden.`);
        });
    };

    const handleJoin = (e) => {
        e.preventDefault();
        run(async () => {
            const name = await joinGroup(uid, joinCode);
            setJoinCode('');
            setMessage(`Du bist der Gruppe „${name}“ beigetreten.`);
        });
    };

    const handleLeave = (group) => {
        if (!window.confirm(`Gruppe „${group.name}“ wirklich verlassen?`)) return;
        run(async () => {
            await leaveGroup(uid, group.code);
            setMessage(`Du hast „${group.name}“ verlassen.`);
        });
    };

    const handleCopy = async (code) => {
        try {
            await navigator.clipboard.writeText(code);
            setCopied(code);
            setTimeout(() => setCopied(''), 2000);
        } catch {
            setError('Kopieren nicht möglich. Bitte den Code abschreiben.');
        }
    };

    return (
        <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 shadow-xl mb-6">
            <h2 className="text-lg font-bold text-white mb-4 border-b border-slate-700 pb-2 flex items-center gap-2">
                <span>👥</span> Gruppen
            </h2>

            {error && <div className="p-3 mb-4 bg-rose-900/30 border border-rose-500/50 text-rose-300 rounded-xl text-sm font-medium">{error}</div>}
            {message && <div className="p-3 mb-4 bg-emerald-900/30 border border-emerald-500/50 text-emerald-300 rounded-xl text-sm font-medium">{message}</div>}

            {/* The user's groups */}
            {loadingGroups ? (
                <p className="text-slate-500 text-sm mb-4">Lade Gruppen...</p>
            ) : groups.length === 0 ? (
                <p className="text-slate-500 text-sm mb-4">Du bist noch in keiner Gruppe. Erstelle eine oder tritt mit einem Code bei.</p>
            ) : (
                <ul className="space-y-2 mb-6">
                    {groups.map(group => (
                        <li key={group.code} className="flex items-center justify-between gap-3 bg-slate-900/60 border border-slate-700 rounded-xl p-3">
                            <div className="min-w-0">
                                <p className="text-white font-medium truncate">{group.name}</p>
                                <p className="text-slate-500 text-xs">
                                    {group.memberCount} {group.memberCount === 1 ? 'Mitglied' : 'Mitglieder'}
                                </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => handleCopy(group.code)}
                                    title="Einladungscode kopieren"
                                    className="font-mono font-bold tracking-widest text-blue-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg px-3 py-1.5 text-sm transition-colors"
                                >
                                    {copied === group.code ? 'Kopiert!' : group.code}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleLeave(group)}
                                    disabled={busy}
                                    className="text-rose-400 hover:text-rose-300 text-sm font-bold px-2 py-1.5 disabled:opacity-50"
                                >
                                    Verlassen
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {/* Create */}
            <form onSubmit={handleCreate} className="mb-4">
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Neue Gruppe erstellen</label>
                <div className="flex gap-2">
                    <input
                        type="text"
                        value={newName}
                        onChange={e => setNewName(e.target.value)}
                        maxLength={40}
                        placeholder="Gruppenname"
                        className={inputClass}
                    />
                    <button type="submit" disabled={busy || !newName.trim()} className={buttonClass}>Erstellen</button>
                </div>
            </form>

            {/* Join */}
            <form onSubmit={handleJoin}>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Gruppe beitreten</label>
                <div className="flex gap-2">
                    <input
                        type="text"
                        value={joinCode}
                        onChange={e => setJoinCode(e.target.value.toUpperCase())}
                        maxLength={8}
                        placeholder="Einladungscode"
                        autoCapitalize="characters"
                        autoComplete="off"
                        className={`${inputClass} font-mono tracking-widest`}
                    />
                    <button type="submit" disabled={busy || !joinCode.trim()} className={buttonClass}>Beitreten</button>
                </div>
            </form>
        </div>
    );
}
