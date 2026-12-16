import { useEffect, useRef, useState } from 'react';
import * as ranking from '../ranking/ranking';
import type { RankState } from '../ranking/ranking';
import { activePrograms, type Program, type Session } from '../types';
import { clearSession, loadSession, newSession, parseSession, saveSession } from './storage';

export type ProgramFields = Omit<Program, 'id'>;

export function useSession() {
  const [session, setSession] = useState<Session>(() => loadSession() ?? newSession());
  const [saveFailed, setSaveFailed] = useState(false);

  // An untouched list is not saved, so edits to data/programs.ts show up until the user changes
  // something in the app.
  const untouched = useRef(session);
  useEffect(() => {
    if (session !== untouched.current) setSaveFailed(!saveSession(session));
  }, [session]);

  const rank = (change: (state: RankState) => RankState) =>
    setSession((s) => (s.rank ? { ...s, rank: change(s.rank) } : s));

  return {
    session,
    saveFailed,

    addProgram(fields: ProgramFields) {
      setSession((s) => {
        const highest = Math.max(0, ...s.programs.map((p) => Number(p.id.slice(1)) || 0));
        const id = `p${highest + 1}`;
        return {
          ...s,
          programs: [...s.programs, { ...fields, id }],
          rank: s.rank && ranking.addProgram(s.rank, id),
        };
      });
    },
    /** Add a list of programs, keeping all answers, or swap the current list for it and start over. */
    importPrograms(list: ProgramFields[], replace: boolean) {
      setSession((s) => {
        const kept = replace ? [] : s.programs;
        const highest = Math.max(0, ...kept.map((p) => Number(p.id.slice(1)) || 0));
        const added = list.map((fields, i) => ({ ...fields, id: `p${highest + i + 1}` }));
        return {
          ...s,
          programs: [...kept, ...added],
          rank:
            s.rank && !replace
              ? ranking.addPrograms(
                  s.rank,
                  added.map((p) => p.id),
                )
              : null,
        };
      });
    },
    /** Empty the list. Only before comparing starts. */
    clearPrograms() {
      setSession((s) => (s.rank ? s : { ...s, programs: [] }));
    },
    editProgram(id: string, fields: ProgramFields) {
      setSession((s) => ({
        ...s,
        programs: s.programs.map((p) => (p.id === id ? { ...p, ...fields } : p)),
      }));
    },
    /** Set the label, the color or both on several programs. */
    tagPrograms(ids: string[], tags: Pick<ProgramFields, 'label' | 'color'>) {
      setSession((s) => ({
        ...s,
        programs: s.programs.map((p) => (ids.includes(p.id) ? { ...p, ...tags } : p)),
      }));
    },
    removeProgram(id: string) {
      setSession((s) =>
        s.rank
          ? { ...s, rank: ranking.removeProgram(s.rank, id) }
          : { ...s, programs: s.programs.filter((p) => p.id !== id) },
      );
    },

    start() {
      const seed = Array.from(crypto.getRandomValues(new Uint32Array(session.programs.length + 1)));
      setSession((s) => {
        let i = 0;
        const random = () => seed[i++ % seed.length] / 2 ** 32;
        return { ...s, rank: ranking.start(s.programs.map((p) => p.id), random) };
      });
    },
    /** Drop all answers and the order, but keep the programs and notes. */
    startOver() {
      setSession((s) => ({ ...s, programs: activePrograms(s), rank: null }));
    },
    /** `ms` is how long the question was on screen. */
    choose(choice: string, ms: number) {
      const at = Date.now();
      rank((state) => ranking.answer(state, choice, at, ms));
    },
    undo: () => rank(ranking.undo),
    resetProgram: (id: string) => rank((state) => ranking.resetProgram(state, id)),
    recheck: (upper: string, lower: string) =>
      rank((state) => ranking.recheck(state, upper, lower)),
    move(from: number, to: number) {
      const at = Date.now();
      rank((state) => ranking.moveProgram(state, from, to, at));
    },

    /** Throws if the file is not a valid session. */
    importJson(json: string) {
      setSession(parseSession(json));
    },
    reset() {
      clearSession();
      const fresh = newSession();
      untouched.current = fresh;
      setSaveFailed(false);
      setSession(fresh);
    },
  };
}

export type SessionApi = ReturnType<typeof useSession>;
