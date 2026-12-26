export function LegalPage({ title, sections }: { title: string; sections: [string, string][] }) {
  return (
    <section className="max-w-3xl mx-auto px-md md:px-lg py-xl md:py-2xl">
      <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-cream">{title}</h1>
      <p className="font-body text-body-md text-cream-muted mt-xs">Last updated December 2026</p>
      <div className="bg-cream text-brown rounded-xl border border-cream-border p-lg md:p-xl mt-xl flex flex-col gap-lg">
        {sections.map(([heading, body]) => (
          <div key={heading}>
            <h2 className="font-title text-title-md text-brown">{heading}</h2>
            <p className="font-body text-body-md text-brown-muted mt-xs">{body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
