import type { ReactNode } from "react";

interface DefinitionProps {
  word: string;
  /** Shown between slashes after the word; left out when blank. */
  pronunciation?: string;
  /** Left out when blank. */
  partOfSpeech?: string;
  definition: string;
  /** A link shown across from the word, e.g. "Read More". */
  link?: ReactNode;
}

export default function Definition({
  word,
  pronunciation,
  partOfSpeech,
  definition,
  link,
}: DefinitionProps) {
  return (
    <section className="flex flex-col border p-2">
      <div className="flex items-baseline justify-between">
        <div className="flex items-baseline gap-2">
          <h3 className="m-0!">{word}</h3>
          {pronunciation && (
            <p className="m-0! text-sm text-neutral-400">/{pronunciation}/</p>
          )}
        </div>
        {link}
      </div>
      {partOfSpeech && (
        <p className="m-1! text-sm text-neutral-400 italic">{partOfSpeech}</p>
      )}
      <p className="m-0! mx-1! mt-3!">{definition}</p>
    </section>
  );
}
