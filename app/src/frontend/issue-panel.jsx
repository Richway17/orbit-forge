import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Heading,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { pageStyle, sectionShell } from './styles';

const appearanceFor = (role) => {
  if (role === 'finish') return 'inprogress';
  if (role === 'decision') return 'success';
  if (role === 'blocker') return 'removed';
  return 'default';
};

const App = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const next = await invoke('getIssueRelay');
        if (cancelled) return;
        if (next && next.error) setError(next.error);
        else setData(next);
      } catch (err) {
        if (!cancelled) {
          setError(err && err.message ? err.message : 'Could not load Orbit status.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <Stack space="space.100" alignInline="center">
        <Spinner size="medium" label="Loading Orbit" />
      </Stack>
    );
  }

  if (error) {
    return (
      <SectionMessage appearance="error" title="Orbit">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }

  const role = (data && data.role) || { role: 'none', label: 'Not on tonight’s Orbit', reason: '' };

  return (
    <Box xcss={pageStyle}>
      <Box xcss={sectionShell}>
        <Stack space="space.200">
          <Text size="large" weight="bold">
            Orbit
          </Text>
          <Lozenge appearance={appearanceFor(role.role)} isBold>
            {role.label}
          </Lozenge>
          <Heading as="h3" size="small">
            {role.reason || 'This ticket is not on the current brief.'}
          </Heading>
          {data && data.brief && data.brief.headline ? (
            <Text size="small" color="color.text.subtle">
              {data.brief.headline}
            </Text>
          ) : null}
        </Stack>
      </Box>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
