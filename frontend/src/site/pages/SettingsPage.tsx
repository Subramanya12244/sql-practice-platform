import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ThemeToggle } from "../../components/ThemeToggle";
import { Button, Container, PageHeader, SwitchRow } from "../components/ui";
import { SchemaEyebrow } from "../components/ledger";
import { Seo } from "../lib/seo";
import { useAuth } from "../lib/auth";
import { exportProgress, setDailyGoal, setTimezoneOffset, setTutorSettings, useProgress } from "../lib/progress";
import { OFFSET_CHOICES, browserOffsetMin, formatOffset } from "../lib/learnerDay";
import { ImportProgress, ResetProgress } from "../components/ProgressDataControls";
import { download, loadCustomDatasets, deleteCustomDataset } from "../lib/datasets";
import { BRAND } from "../../brand";
import { HelpSettings } from "../help/HelpSettings";
import { MotionToggle } from "../components/visual/MotionToggle";

/** A ruled section, not a box: a 3 px rule, the heading and its note on the left, the controls on the right (stacked on a phone). */
function Section({ n, title, description, children }: { n: number; title: string; description?: string; children: React.ReactNode }) {
  const id = `set-${n}`;
  return (
    <section aria-labelledby={id} className="rule-heavy grid gap-x-10 gap-y-3 py-6 md:grid-cols-[13rem_minmax(0,1fr)]">
      <div>
        <SchemaEyebrow section={n} />
        <h2 id={id} className="mt-2 font-display text-lg font-bold text-ink">{title}</h2>
        {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
      </div>
      <div className="divide-y divide-surface-border text-sm">{children}</div>
    </section>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <div className="py-3 first:pt-0 last:pb-0">{children}</div>;
}

export function SettingsPage() {
  const progress = useProgress();
  const { enabled, session, profile } = useAuth();
  const [customs, setCustoms] = useState(0);
  useEffect(() => setCustoms(loadCustomDatasets().length), []);
  const tutor = progress.tutor ?? { maxLevel: 5, confirmSolution: true };
  const [deviceOffset, setDeviceOffset] = useState<number | null>(null);
  useEffect(() => setDeviceOffset(browserOffsetMin()), []);
  const offset = progress.tzOffsetMin ?? deviceOffset ?? 0;
  const offsets = OFFSET_CHOICES.includes(offset) ? OFFSET_CHOICES : [...OFFSET_CHOICES, offset].sort((a, b) => a - b);
  const sel = "rounded border border-surface-border bg-surface px-2 py-1 text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/30";

  return (
    <Container className="max-w-3xl">
      <Seo title="Settings" description={`${BRAND.name} settings.`} path="/settings" noindex />
      <PageHeader eyebrow={BRAND.name} title="Settings" />
      <div>
        <Section n={1} title="Appearance" description="Light, dark or follow your system, and how much the interface moves.">
          <Row><ThemeToggle /></Row>
          <Row>
            <div className="flex flex-wrap items-center justify-between gap-3 text-ink">
              <span>Reduce motion: follow your system, always reduce, or always animate. Reducing it turns off scroll, pointer and entrance animation across the site.</span>
              <MotionToggle />
            </div>
          </Row>
        </Section>

        <Section n={2} title="Help and tours" description="Replay the welcome tour or start guided tours again.">
          <Row><HelpSettings /></Row>
        </Section>

        <Section n={3} title="Learning" description="Pace and how much help the tutor gives.">
          <label className="flex items-center justify-between gap-4 pb-3 text-ink">
            Daily goal (learning actions per day)
            <select className={sel} value={progress.dailyGoal ?? 3} onChange={(e) => setDailyGoal(Number(e.target.value))}>
              {[1, 2, 3, 5, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <div className="py-3 text-ink">
            <label className="flex items-center justify-between gap-4">
              Your timezone (when a new day starts)
              <select className={sel} value={offset} onChange={(e) => setTimezoneOffset(Number(e.target.value))} aria-describedby="tz-help">
                {offsets.map((m) => <option key={m} value={m}>{formatOffset(m)}</option>)}
              </select>
            </label>
            <p id="tz-help" className="mt-1 text-xs text-ink-muted">
              Your streak, daily goal, reviews and missions run from midnight to midnight in this timezone. It was set from this device when you first saved progress; change it if you travel or move.
              Days already recorded keep their dates. Accounts count XP, leaderboard weeks and the streak achievements by UTC day.
              {deviceOffset !== null && deviceOffset !== offset && <> <button type="button" className="text-ink underline underline-offset-2" onClick={() => setTimezoneOffset(deviceOffset)}>Use this device's timezone ({formatOffset(deviceOffset)})</button></>}
            </p>
          </div>
          <label className="flex items-center justify-between gap-4 py-3 text-ink">
            Highest hint level the tutor may show
            <select className={sel} value={tutor.maxLevel} onChange={(e) => setTutorSettings({ ...tutor, maxLevel: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <SwitchRow label="Ask before showing a complete solution" checked={tutor.confirmSolution} onChange={(checked) => setTutorSettings({ ...tutor, confirmSolution: checked })} />
        </Section>

        <Section n={4} title="Account">
          <Row>{!enabled ? (
            <p className="text-ink-muted">Accounts aren't enabled on this deployment; progress is kept in this browser.</p>
          ) : session ? (
            <p className="text-ink-muted">Signed in as <strong className="text-ink">{profile?.username}</strong>. <Link to="/account" className="text-ink underline">Manage account</Link></p>
          ) : (
            <p className="text-ink-muted"><Link to="/login" className="text-ink underline">Sign in</Link> to sync progress across devices.</p>
          )}</Row>
        </Section>

        <Section n={5} title="Your data" description="Everything here stays in this browser unless you export it.">
          <Row>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => download("dataforge-progress.json", exportProgress(), "application/json")}>Export progress</Button>
            <ImportProgress size="sm">Import progress</ImportProgress>
          </div>
          </Row>
          <Row><p className="text-ink-muted">
            Generated datasets stored in this browser: {customs}.{" "}
            {customs > 0 && (
              <button type="button" className="text-danger underline underline-offset-2" onClick={() => {
                if (!confirm("Delete all generated datasets from this browser?")) return;
                for (const d of loadCustomDatasets()) deleteCustomDataset(d.id);
                setCustoms(0);
              }}>Delete them</button>
            )}
          </p></Row>
          <Row><ResetProgress>Reset progress in this browser</ResetProgress></Row>
        </Section>
      </div>
    </Container>
  );
}
