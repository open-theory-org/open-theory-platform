import katex from 'katex';

/** KaTeX, rendered to a string. Works in server and client components. */
export function Tex({ children, display = false, className = '' }: { children: string; display?: boolean; className?: string }) {
  const html = katex.renderToString(children, { displayMode: display, throwOnError: false, output: 'html' });
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Prose with inline math delimited by $…$. */
export function RichText({ children, className = '' }: { children: string; className?: string }) {
  // Inline math as $…$, and inline code as `…` (the core's atlas cards name Lean declarations that way).
  const parts = children.split(/(\$[^$]+\$|`[^`]+`)/g);
  return (
    <span className={className}>
      {parts.map((p, i) =>
        p.startsWith('$') && p.endsWith('$') && p.length > 2 ? (
          <Tex key={i}>{p.slice(1, -1)}</Tex>
        ) : p.startsWith('`') && p.endsWith('`') && p.length > 2 ? (
          <code key={i} className="font-mono text-[0.88em]">
            {p.slice(1, -1)}
          </code>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </span>
  );
}
