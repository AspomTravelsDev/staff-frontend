"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import "react-quill-new/dist/quill.snow.css";

const ReactQuill = dynamic(() => import("react-quill-new"), {
  ssr: false,
  loading: () => (
    <div className="min-h-[260px] rounded-md border border-input bg-muted/20 p-3 text-sm text-muted-foreground">
      Loading editor…
    </div>
  ),
});

const QUILL_MODULES = {
  toolbar: [
    [{ header: [2, 3, false] }],
    ["bold", "italic", "underline"],
    [{ list: "ordered" }, { list: "bullet" }],
    ["blockquote"],
    ["clean"],
  ],
};

const QUILL_FORMATS = [
  "header",
  "bold",
  "italic",
  "underline",
  "list",
  "blockquote",
];

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "h1",
  "h2",
  "h3",
  "h4",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "ul",
  "ol",
  "li",
  "blockquote",
]);

export function stripHtmlToText(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizePassageHtml(html: string): string {
  // Strip dangerous blocks completely
  let cleaned = html
    .replace(/<\s*(script|style|iframe|object|embed|svg|math)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed)[^>]*\/?>/gi, "");

  // Remove all attributes from tags (prevents onclick, style, href="javascript:...", etc.)
  cleaned = cleaned.replace(/<\/?([a-zA-Z0-9-]+)(?:\s+[^>]*)?>/g, (match, rawTag: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      return "";
    }
    const isClosing = match.startsWith("</");
    if (isClosing) {
      return `</${tag}>`;
    }
    if (tag === "br") {
      return "<br />";
    }
    return `<${tag}>`;
  });

  return cleaned;
}

export function ComprehensionPassageEditor({
  id,
  value,
  onChange,
  placeholder,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const { wordCount, readMinutes } = useMemo(() => {
    const plain = stripHtmlToText(value);
    if (!plain) return { wordCount: 0, readMinutes: 0 };
    const words = plain.split(/\s+/).filter(Boolean).length;
    return {
      wordCount: words,
      readMinutes: Math.max(1, Math.ceil(words / 200)),
    };
  }, [value]);

  return (
    <div id={id} className="space-y-1.5">
      <div
        className={cn(
          "overflow-hidden rounded-md border border-input bg-background shadow-xs focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20",
          "[&_.ql-toolbar.ql-snow]:border-0 [&_.ql-toolbar.ql-snow]:border-b [&_.ql-toolbar.ql-snow]:border-input [&_.ql-toolbar.ql-snow]:bg-muted/40 [&_.ql-toolbar.ql-snow]:px-2 [&_.ql-toolbar.ql-snow]:py-1.5",
          "[&_.ql-container.ql-snow]:border-0 [&_.ql-container.ql-snow]:font-sans [&_.ql-container.ql-snow]:text-sm",
          "[&_.ql-editor]:min-h-[220px] [&_.ql-editor]:leading-relaxed [&_.ql-editor]:text-foreground",
          "[&_.ql-editor.ql-blank::before]:text-muted-foreground [&_.ql-editor.ql-blank::before]:not-italic",
          "[&_.ql-stroke]:stroke-foreground/75 [&_.ql-fill]:fill-foreground/75 [&_.ql-picker]:text-foreground/80",
          "[&_.ql-picker-options]:bg-popover [&_.ql-picker-options]:border-border [&_.ql-picker-options]:text-popover-foreground"
        )}
      >
        <ReactQuill
          theme="snow"
          value={value}
          onChange={onChange}
          modules={QUILL_MODULES}
          formats={QUILL_FORMATS}
          placeholder={placeholder}
        />
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
        <span>Supports headings, bold, italic, underline, lists, and quotes.</span>
        <span>
          {wordCount} word{wordCount === 1 ? "" : "s"}
          {wordCount > 0 ? ` · ~${readMinutes} min read` : ""}
        </span>
      </div>
    </div>
  );
}

export function ComprehensionPassageContent({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  const hasHtml = /<[a-z][\s\S]*>/i.test(content);

  if (!hasHtml) {
    return (
      <div
        className={cn(
          "whitespace-pre-wrap text-sm leading-relaxed text-foreground",
          className
        )}
      >
        {content}
      </div>
    );
  }

  const sanitized = sanitizePassageHtml(content);

  return (
    <div
      className={cn(
        "text-sm leading-relaxed text-foreground",
        "[&_h1]:mt-4 [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-semibold",
        "[&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold",
        "[&_h3]:mt-3 [&_h3]:mb-1.5 [&_h3]:text-base [&_h3]:font-semibold",
        "[&_h4]:mt-3 [&_h4]:mb-1 [&_h4]:text-sm [&_h4]:font-semibold",
        "[&_p]:mb-3 [&_p:last-child]:mb-0",
        "[&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5",
        "[&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5",
        "[&_li]:mb-1",
        "[&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-primary/40 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-muted-foreground",
        className
      )}
      dangerouslySetInnerHTML={{ __html: sanitized }}
    />
  );
}
