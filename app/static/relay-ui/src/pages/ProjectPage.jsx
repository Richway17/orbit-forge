import React, { useCallback, useEffect, useState } from 'react';
import { invoke, asError } from '../lib/bridge';
import BriefPage from './BriefPage';

export default function ProjectPage() {
  const [brief, setBrief] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState('');

  const applyBrief = (payload) => {
    const err = asError(payload, 'Could not load the Orbit brief.');
    if (err) {
      setError(err);
      if (payload && payload.brief) setBrief(payload.brief);
      return;
    }
    setError(null);
    setBrief(payload && payload.brief ? payload.brief : payload);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await invoke('getBrief');
      applyBrief(result);
      if (result && result.stale) {
        setLoading(false);
        const fresh = await invoke('refreshBrief');
        if (fresh && !fresh.error) applyBrief(fresh);
      }
    } catch (err) {
      setError(asError({ error: err && err.message }, 'Could not load the Orbit brief.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function seedDemo() {
    setBusy('seed');
    setProgress('Building the Lagos–SF demo…');
    setError(null);
    try {
      const result = await invoke('seedDemo');
      if (result && result.pending) {
        setProgress('Finishing the brief…');
        await pollBrief();
        return;
      }
      applyBrief(result);
      setProgress('');
    } catch (err) {
      setError(asError({ error: err && err.message }, 'Could not seed the Lagos–San Francisco demo.'));
      setProgress('Checking whether the demo tickets are already in the project…');
      await pollBrief();
    } finally {
      setBusy('');
    }
  }

  async function pollBrief(tries = 6) {
    for (let i = 0; i < tries; i += 1) {
      try {
        const result = await invoke('getBrief');
        const err = asError(result, 'Could not load the Orbit brief.');
        if (!err && result) {
          const next = result.brief || result;
          applyBrief(result);
          if (next && ((next.finishThese && next.finishThese.length) || (next.agedBlockers && next.agedBlockers.length))) {
            setProgress('');
            return;
          }
        }
      } catch {
        // keep polling
      }
      await new Promise((resolve) => window.setTimeout(resolve, 2000));
    }
    setProgress('');
  }

  async function closeShift() {
    setBusy('close');
    try {
      const result = await invoke('closeShift');
      applyBrief(result);
    } catch (err) {
      setError(asError({ error: err && err.message }, 'Could not close the shift.'));
    } finally {
      setBusy('');
    }
  }

  async function accept(verdict) {
    setBusy('baton');
    try {
      const result = await invoke('acceptBaton', { verdict: verdict || 'confirmed' });
      const err = asError(result, 'Could not accept the baton.');
      if (err) {
        setError(err);
        return;
      }
      setError(null);
      setBrief(result.brief || { ...brief, baton: result.baton });
    } catch (err) {
      setError(asError({ error: err && err.message }, 'Could not accept the baton.'));
    } finally {
      setBusy('');
    }
  }

  async function ask(question) {
    setBusy('ask');
    try {
      const result = await invoke('askOvernight', { question });
      const err = asError(result, 'Could not ask that overnight question.');
      if (err) {
        setError(err);
        return;
      }
      setError(null);
      if (result.brief) setBrief(result.brief);
      else if (result.overnight) setBrief({ ...brief, overnight: result.overnight });
    } catch (err) {
      setError(asError({ error: err && err.message }, 'Could not ask that overnight question.'));
    } finally {
      setBusy('');
    }
  }

  async function postHandoff(text, issueKeys) {
    setBusy('post');
    try {
      const result = await invoke('postHandoff', { text, issueKeys });
      const err = asError(result, 'Could not post the handoff note.');
      if (err) {
        setError(err);
        return;
      }
      setError(null);
      // Show the post in the note and the log immediately; no refresh needed.
      setBrief((prev) => {
        const entry = {
          ...result.posted,
          from: prev && prev.outgoingShift && prev.outgoingShift.name,
          to: prev && prev.incomingShift && prev.incomingShift.name,
          waitedHours: prev && prev.handoffCost ? prev.handoffCost.hours : null,
        };
        return {
          ...prev,
          handoff: { ...(prev && prev.handoff), text, posted: result.posted },
          handoffLog: [entry, ...((prev && prev.handoffLog) || [])].slice(0, 20),
        };
      });
    } catch (err) {
      setError(asError({ error: err && err.message }, 'Could not post the handoff note.'));
    } finally {
      setBusy('');
    }
  }

  async function saveRate(rate) {
    try {
      const result = await invoke('saveCostRate', { rate });
      const err = asError(result, 'Could not save the hourly rate.');
      if (err) {
        setError(err);
        return;
      }
      setBrief((prev) =>
        prev && prev.handoffCost ? { ...prev, handoffCost: { ...prev.handoffCost, rate: result.rate } } : prev,
      );
    } catch (err) {
      setError(asError({ error: err && err.message }, 'Could not save the hourly rate.'));
    }
  }

  if (loading && !brief) {
    return <div className="loading">Compiling tonight’s Orbit…</div>;
  }

  return (
    <BriefPage
      brief={brief}
      error={error}
      progress={progress}
      busy={busy}
      onAccept={accept}
      onSeed={seedDemo}
      onClose={closeShift}
      onDismissError={() => setError(null)}
      onAsk={ask}
      onPost={postHandoff}
      onSaveRate={saveRate}
    />
  );
}
