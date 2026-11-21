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
    />
  );
}
