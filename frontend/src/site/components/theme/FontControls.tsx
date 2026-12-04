import { CONTROL_CLASS, Field, Segmented, Slider } from "../studio";
import { BODY_SCALE_RANGE, CODE_SIZE_RANGE, fontsFor, getFont, type FontCategory } from "../../lib/theme/fonts";
import { setFonts } from "../../lib/theme/store";
import type { ThemeFonts } from "../../lib/theme/types";

const ROLES: { role: FontCategory; label: string; idKey: "heading" | "body" | "code"; weightKey: "headingWeight" | "bodyWeight" | "codeWeight"; hint: string }[] = [
  { role: "heading", label: "Headings", idKey: "heading", weightKey: "headingWeight", hint: "Page and section titles." },
  { role: "body", label: "Body text", idKey: "body", weightKey: "bodyWeight", hint: "Paragraphs, buttons, menus." },
  { role: "code", label: "Code and editors", idKey: "code", weightKey: "codeWeight", hint: "SQL and Python editors, code blocks." },
];

export function FontControls({ fonts }: { fonts: ThemeFonts }) {
  return (
    <div className="space-y-5">
      {ROLES.map(({ role, label, idKey, weightKey, hint }) => {
        const entry = getFont(fonts[idKey]);
        const weights = entry?.weights ?? [400, 700];
        return (
          <div key={role} className="space-y-2.5" data-testid={`font-${role}`}>
            <Field label={label} hint={entry ? `${hint} ${entry.note}` : hint}>
              {(a) => (
                <select {...a} className={CONTROL_CLASS} value={fonts[idKey]} data-testid={`font-select-${role}`} onChange={(e) => setFonts({ [idKey]: e.currentTarget.value })}>
                  {fontsFor(role).map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
              )}
            </Field>
            <Segmented
              label={`${label} weight`}
              size="sm"
              value={String(fonts[weightKey])}
              options={weights.map((w) => ({ value: String(w), label: String(w) }))}
              onChange={(v) => setFonts({ [weightKey]: Number(v) })}
            />
          </div>
        );
      })}
      <Slider
        label="Text size"
        value={fonts.bodyScale}
        min={BODY_SCALE_RANGE.min}
        max={BODY_SCALE_RANGE.max}
        step={BODY_SCALE_RANGE.step}
        format={(v) => `${Math.round(v * 100)}%`}
        onChange={(v) => setFonts({ bodyScale: v })}
        data-testid="font-scale"
      />
      <Slider
        label="Code size"
        value={fonts.codeSizePx}
        min={CODE_SIZE_RANGE.min}
        max={CODE_SIZE_RANGE.max}
        step={CODE_SIZE_RANGE.step}
        format={(v) => `${v} px`}
        onChange={(v) => setFonts({ codeSizePx: v })}
        data-testid="font-code-size"
      />
    </div>
  );
}
