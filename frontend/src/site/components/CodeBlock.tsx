import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { highlightSql, sanitizeHtml } from "./Markdown";
import { sendTo } from "../lib/handoff";

/**
 * Code that a learner wrote (another learner's shared solution, your own run history), shown as a literal block.
 * It never goes through the Markdown pipeline, so backticks, links or images inside the code stay plain text
 * (V-PROD-1: a shared solution containing ``` used to close the fence and render live Markdown).
 * It has the same markup, styling and Copy / Run buttons as the code blocks the Markdown renderer makes.
 */
export function CodeBlock({ code, lang, className = "" }: { code: string; lang: "sql" | "python-syntax" | "text"; className?: string }) {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    });
  };
  const run = () => {
    sendTo({ tool: "playground", a: code });
    navigate("/playground");
  };
  return (
    <div className={`prose-site ${className}`}>
      <div className="code-block">
        <div className="code-actions">
          <button type="button" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
          {lang === "sql" && <button type="button" onClick={run}>Run in playground</button>}
        </div>
        <pre tabIndex={0}>
          {lang === "sql" ? (
            // highlightSql escapes everything it outputs; sanitizing again keeps a second guard in place.
            <code className="language-sql" dangerouslySetInnerHTML={{ __html: sanitizeHtml(highlightSql(code)) }} />
          ) : (
            <code className={`language-${lang}`}>{code}</code>
          )}
        </pre>
      </div>
    </div>
  );
}
