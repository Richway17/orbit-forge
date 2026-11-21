import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  User,
} from '@forge/react';
import { invoke, view } from '@forge/bridge';
import { cardStyle, headerStyle, pageStyle, sectionShell } from './styles';

const Section = ({ eyebrow, title, empty, children, count }) => (
  <Box xcss={sectionShell}>
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        <Heading as="h2" size="medium">
          {title}
        </Heading>
        {typeof count === 'number' ? <Badge appearance="primary">{count}</Badge> : null}
      </Inline>
      <Text size="small" weight="semibold" color="color.text.subtle">
        {eyebrow}
      </Text>
      {count === 0 ? (
        <Text color="color.text.subtle">{empty}</Text>
      ) : (
        children
      )}
    </Stack>
  </Box>
);

const IssueRow = ({ issueKey, summary, detail, tag, appearance }) => (
  <Box xcss={cardStyle}>
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center">
        <Text weight="bold">{issueKey}</Text>
        {tag ? <Lozenge appearance={appearance || 'inprogress'} isBold>{tag}</Lozenge> : null}
      </Inline>
      <Text weight="semibold">{summary}</Text>
      {detail ? <Text size="small">{detail}</Text> : null}
    </Stack>
  </Box>
);

const App = () => {
  const [loading, setLoading] = useState(true);
  const [closing, setClosing] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState(null);
  const [brief, setBrief] = useState(null);
  const [projectKey, setProjectKey] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const context = await view.getContext();
      const key =
        (context.extension && context.extension.project && context.extension.project.key) ||
        null;
      setProjectKey(key);
      const next = await invoke('getBrief', { projectKey: key });
      if (next && next.error) setError(next.error);
      else setBrief(next);
    } catch (err) {
      setError(err && err.message ? err.message : 'Could not load the Orbit brief.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const seedDemo = async () => {
    setSeeding(true);
    setError(null);
    try {
      const next = await invoke('seedDemo', { projectKey });
      if (next && next.error) setError(next.error);
      else setBrief(next.brief);
    } catch (err) {
      setError(err && err.message ? err.message : 'Could not load the demo data.');
    } finally {
      setSeeding(false);
    }
  };

  const closeShift = async () => {
    setClosing(true);
    setError(null);
    try {
      const next = await invoke('closeShift', { projectKey });
      if (next && next.error) setError(next.error);
      else setBrief(next);
    } catch (err) {
      setError(err && err.message ? err.message : 'Could not close the shift.');
    } finally {
      setClosing(false);
    }
  };

  if (loading) {
    return (
      <Box xcss={pageStyle}>
        <Stack space="space.200" alignInline="center">
          <Spinner size="large" label="Loading Orbit" />
          <Text weight="bold">Building the next-shift brief…</Text>
        </Stack>
      </Box>
    );
  }

  return (
    <Box xcss={pageStyle}>
      <Stack space="space.400">
        <Box xcss={headerStyle}>
          <Stack space="space.200">
            <Text size="large" weight="bold" color="color.text.inverse">
              Orbit
            </Text>
            <Heading as="h1" size="xlarge" color="color.text.inverse">
              {brief && brief.headline ? brief.headline : 'No brief yet.'}
            </Heading>
            {brief ? (
              <Text weight="semibold" color="color.text.inverse">
                {`${brief.outgoingShift.name} closed at ${brief.outgoingShift.endedLocal} · ${brief.incomingShift.name} starts at ${brief.incomingShift.startsLocal}`}
              </Text>
            ) : null}
            <Inline space="space.100">
              <Button appearance="primary" onClick={closeShift} isLoading={closing}>
                Close my shift
              </Button>
              <Button appearance="default" onClick={seedDemo} isLoading={seeding}>
                Load Lagos-SF demo
              </Button>
              <Button appearance="subtle" onClick={load}>
                Refresh
              </Button>
            </Inline>
          </Stack>
        </Box>

        {error ? (
          <SectionMessage appearance="error" title="Orbit could not finish this brief">
            <Text>{error}</Text>
          </SectionMessage>
        ) : null}

        {brief ? (
          <Stack space="space.300">
            <Section
              title="Finish these"
              eyebrow="Almost done on the outgoing shift. Finish them. Do not start over."
              empty="Nothing almost finished this shift."
              count={brief.finishThese.length}
            >
              <Stack space="space.200">
                {brief.finishThese.map((item) => (
                  <IssueRow
                    key={item.key}
                    issueKey={item.key}
                    summary={item.summary}
                    detail={(item.reasons && item.reasons[0]) || ''}
                    tag="Finish this"
                    appearance="inprogress"
                  />
                ))}
              </Stack>
            </Section>

            <Section
              title="Do not reopen"
              eyebrow="Decisions already made. Read them. Do not relitigate them."
              empty="No locked decisions in this window."
              count={brief.doNotReopen.length}
            >
              <Stack space="space.200">
                {brief.doNotReopen.map((item) => (
                  <IssueRow
                    key={`${item.issueKey}-${item.source}`}
                    issueKey={item.issueKey}
                    summary={item.summary}
                    detail={item.quote || 'Marked as a locked decision'}
                    tag="Do not reopen"
                    appearance="success"
                  />
                ))}
              </Stack>
            </Section>

            <Section
              title="Aged blockers"
              eyebrow="Stuck long enough that the incoming shift must act or ping."
              empty="No blockers aged overnight."
              count={brief.agedBlockers.length}
            >
              <Stack space="space.200">
                {brief.agedBlockers.map((item) => (
                  <IssueRow
                    key={item.key}
                    issueKey={item.key}
                    summary={item.summary}
                    detail={item.reason || `Blocked for ${item.ageHours} hours`}
                    tag="Aged blocker"
                    appearance="removed"
                  />
                ))}
              </Stack>
            </Section>

            <Section
              title="First 15 minutes"
              eyebrow="A ranked start plan for the incoming shift."
              empty="No start plan — it was a quiet handoff."
              count={brief.first15.length}
            >
              <Stack space="space.200">
                {brief.first15.map((item, index) => (
                  <IssueRow
                    key={`plan-${item.key}`}
                    issueKey={`${index + 1}. ${item.key}`}
                    summary={item.summary}
                    detail={item.action}
                    appearance="new"
                  />
                ))}
              </Stack>
            </Section>

            {brief.pingWhenAwake && brief.pingWhenAwake.length ? (
              <Box xcss={sectionShell}>
                <Stack space="space.200">
                  <Heading as="h2" size="medium">
                    Ping when they wake
                  </Heading>
                  <Inline space="space.100">
                    {brief.pingWhenAwake.map((person) =>
                      person.accountId ? (
                        <User key={person.accountId} accountId={person.accountId} />
                      ) : (
                        <Text key={person.displayName} weight="bold">
                          {person.displayName}
                        </Text>
                      )
                    )}
                  </Inline>
                </Stack>
              </Box>
            ) : null}

            <Text size="small" color="color.text.subtle">
              Default shifts are Lagos 09:00–18:00, London 09:00–18:00, and US West 09:00–18:00. Orbit compiles automatically near a shift end, or when you close your shift.
            </Text>
          </Stack>
        ) : (
          <Text weight="semibold">Open Close my shift to write the first brief for this project.</Text>
        )}
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
