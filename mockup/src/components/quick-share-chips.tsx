import { Microphone, Pencil, Book, BookOpen } from "@phosphor-icons/react";

const chipIcons: Record<string, React.ReactNode> = {
  "Ses Kaydı": <Microphone size={14} weight="fill" />,
  Düşünce: <Pencil size={14} weight="fill" />,
  Şiir: <Book size={14} weight="fill" />,
  "Kitap Notu": <BookOpen size={14} weight="fill" />,
};

type QuickShareChipsProps = { items: string[] };

export function QuickShareChips({ items }: QuickShareChipsProps) {
  return (
    <section
      aria-labelledby="quick-share-heading"
      className="bg-white px-5 pt-1 pb-3 border-b border-neutral-100"
    >
      <h2 id="quick-share-heading" className="sr-only">
        Hızlı paylaşım
      </h2>
      <div
        className="flex gap-2 overflow-x-auto"
        style={{ scrollbarWidth: "none" }}
      >
        {items.map((item) => (
          <button key={item} type="button" className="chip flex-shrink-0">
            <span style={{ color: "hsl(17,68%,52%)" }}>{chipIcons[item]}</span>
            {item}
          </button>
        ))}
      </div>
    </section>
  );
}
