/** A value the site owner still has to fill in. Loud on purpose. */
export function Blank({ children }: { children: string }) {
  return <mark className="rounded bg-b px-1.5 text-ground">[{children}]</mark>;
}

export function Legal({ title, draft, sections }: { title: string; draft: string; sections: [string, React.ReactNode][] }) {
  return (
    <article className="max-w-[68ch] py-10">
      <h1 className="display text-5xl">{title}</h1>
      <p className="mt-5 rounded-lg border border-b px-4 py-3">{draft}</p>
      {sections.map(([heading, body]) => (
        <section key={heading} className="mt-8">
          <h2 className="text-lg font-bold">{heading}</h2>
          <div className="mt-2 grid gap-3 text-mute">{body}</div>
        </section>
      ))}
    </article>
  );
}
