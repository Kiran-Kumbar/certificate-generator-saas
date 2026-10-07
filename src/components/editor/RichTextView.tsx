"use client";

import { Fragment, useMemo } from "react";
import { parseRichText, RunStyle } from "@/lib/rich-text";

interface RichTextViewProps {
  /** Markup using <b>, <i>, <u>, <color=#hex>, <blue>, <gold> and \n line breaks */
  markup: string;
  base: RunStyle;
  /** Highlight unresolved {{variables}} as chips (editor canvas) */
  highlightVariables?: boolean;
}

const VARIABLE_SPLIT = /(\{\{\s*\w+\s*\}\})/g;

/** Renders certificate rich-text markup the same way the PDF engine styles it. */
export function RichTextView({ markup, base, highlightVariables = false }: RichTextViewProps) {
  const runs = useMemo(() => parseRichText(markup, base), [markup, base]);

  return (
    <>
      {runs.map((run, idx) => {
        if (run.text === "\n") return <br key={idx} />;
        const style: React.CSSProperties = {
          fontWeight: run.bold ? 700 : 400,
          fontStyle: run.italic ? "italic" : "normal",
          textDecoration: run.underline ? "underline" : "none",
          color: run.color,
        };
        if (!highlightVariables) {
          return (
            <span key={idx} style={style}>
              {run.text}
            </span>
          );
        }
        return (
          <span key={idx} style={style}>
            {run.text.split(VARIABLE_SPLIT).map((part, j) =>
              /^\{\{\s*\w+\s*\}\}$/.test(part) ? (
                <span
                  key={j}
                  className="rounded bg-sky-100/90 px-0.5 text-sky-800 ring-1 ring-sky-300"
                  style={{ fontFamily: "inherit" }}
                >
                  {part.replace(/\s+/g, "")}
                </span>
              ) : (
                <Fragment key={j}>{part}</Fragment>
              )
            )}
          </span>
        );
      })}
    </>
  );
}
