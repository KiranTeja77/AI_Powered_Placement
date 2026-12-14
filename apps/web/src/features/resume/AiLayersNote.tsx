const LAYERS: { name: string; kind: string; body: string }[] = [
  {
    name: 'Rules',
    kind: 'Fixed rules and a skill list, no learning',
    body: 'Find your skills, grade the evidence and score every role. This is what the readiness numbers come from, and every skill points at the words it came from.',
  },
  {
    name: 'Pre-trained embeddings',
    kind: 'A ready-made language model, used only to compare meaning',
    body: 'Measures how close your wording is to a role or a job description. It adds the meaning-level fit and the closest resume sentence per requirement. It never adds a skill.',
  },
  {
    name: 'Trained classifier',
    kind: 'A model trained on public resumes',
    body: 'Guesses which field your resume reads like, from the words in it. Its labels are US job titles that do not map to our roles, so it is a rough signal and changes no score.',
  },
]

/** What each AI layer does, in plain words, and what was tried and left off. */
export function AiLayersNote() {
  return (
    <section aria-labelledby="ai-layers-heading" className="space-y-3">
      <h3 id="ai-layers-heading" className="text-base font-semibold text-text">
        How the AI layers work
      </h3>
      <p className="text-base text-text-muted">
        The rules are the base. The other layers sit beside them and never change a skill or a
        score.
      </p>
      <ol className="space-y-3">
        {LAYERS.map((layer, index) => (
          <li key={layer.name} className="grid grid-cols-[1.5rem_1fr] gap-2">
            <span className="font-mono text-sm text-text-muted">{index + 1}.</span>
            <div>
              <p className="text-base font-medium text-text">
                {layer.name} <span className="font-normal text-text-muted">· {layer.kind}</span>
              </p>
              <p className="text-base text-text-muted">{layer.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="text-sm text-text-muted">
        Two more layers were built and measured, a skill finder based on embeddings and a trained
        skill tagger. Neither beat the rules on our own test resumes, so they are switched off.
      </p>
    </section>
  )
}
