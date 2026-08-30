/* The agent's answers carry **emphasis** for the criterion names and
   the source titles. Rendering just that, rather than reaching for a
   markdown dependency, keeps the message surface predictable — and
   the review panel and the workspace read the same messages, so they
   render them the same way. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("\n\n").map((paragraph, index) => (
        <p key={index} className="q-msg-p">
          {paragraph.split(/(\*\*[^*]+\*\*)/g).map((part, partIndex) =>
            part.startsWith("**") && part.endsWith("**") ? (
              <strong key={partIndex}>{part.slice(2, -2)}</strong>
            ) : (
              <span key={partIndex}>{part}</span>
            ),
          )}
        </p>
      ))}
    </>
  );
}
