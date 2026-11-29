import katex from 'katex';

/** KaTeX, rendered to a string. Works in server and client components. */
export function Tex({ children, display = false, className = '' }: { children: string; display?: boolean; className?: string }) {
  const html = katex.renderToString(children, { displayMode: display, throwOnError: false, output: 'html' });
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Prose with inline math delimited by $…$. */
export function RichText({ children, className = '' }: { children: string; className?: string }) {
  const parts = children.split(/(\$[^$]+\$)/g);
  return (
    <span className={className}>
      {parts.map((p, i) =>
        p.startsWith('$') && p.endsWith('$') && p.length > 2 ? <Tex key={i}>{p.slice(1, -1)}</Tex> : <span key={i}>{p}</span>,
      )}
    </span>
  );
}
