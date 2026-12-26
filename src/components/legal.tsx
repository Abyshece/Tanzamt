/** A value the site owner still has to fill in. Loud on purpose. */
export function Blank({ children }: { children: string }) {
  return <mark className="rounded bg-[#0a5bd3] px-1.5 text-white">[{children}]</mark>;
}

export function Legal({ title, draft, sections }: { title: string; draft: string; sections: [string, React.ReactNode][] }) {
  return (
    <article className="card mx-auto my-6 max-w-[74ch] p-6 sm:p-10">
      <h1 className="display text-5xl">{title}</h1>
      <p className="mt-5 rounded-2xl bg-raised px-5 py-4">{draft}</p>
      {sections.map(([heading, body]) => (
        <section key={heading} className="mt-8">
          <h2 className="text-lg font-bold">{heading}</h2>
          <div className="mt-2 grid gap-3 text-mute">{body}</div>
        </section>
      ))}
    </article>
  );
}
