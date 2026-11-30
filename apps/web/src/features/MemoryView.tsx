import { useMemo, useState } from "react";
import {
  MEMORY_CATEGORIES,
  MEMORY_CATEGORY_LABELS,
  searchMemories,
  type MemoryCategory,
} from "@veronica/contracts";
import { useVeronica } from "@/state/VeronicaContext";
import { relativeTime } from "@/lib/format";
import {
  Badge,
  Button,
  Input,
  Modal,
  Panel,
  SectionTitle,
  Textarea,
  Toggle,
  cx,
} from "@/components/ui";
import { IconMemory, IconPin, IconPlus, IconTrash } from "@/components/icons";

export function MemoryView() {
  const { memories, addMemory, deleteMemory, toggleMemoryPin } = useVeronica();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<MemoryCategory | "all">("all");
  const [open, setOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<MemoryCategory>("preference");
  const [tags, setTags] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [pinned, setPinned] = useState(false);

  const rows = useMemo(() => {
    const base = filter === "all" ? memories : memories.filter((m) => m.category === filter);
    return searchMemories(base, query, 100);
  }, [memories, filter, query]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of memories) map.set(m.category, (map.get(m.category) ?? 0) + 1);
    return map;
  }, [memories]);

  function reset() {
    setTitle("");
    setContent("");
    setCategory("preference");
    setTags("");
    setIsPrivate(false);
    setPinned(false);
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 md:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <SectionTitle hint="You decide what Veronica remembers. Inspect, correct, export or delete anything.">
            Memory
          </SectionTitle>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your memory…"
              aria-label="Search memory"
            />
            <Button variant="primary" onClick={() => setOpen(true)}>
              <IconPlus className="h-4 w-4" /> Add memory
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
            All {memories.length}
          </FilterChip>
          {MEMORY_CATEGORIES.map((c) => (
            <FilterChip key={c} active={filter === c} onClick={() => setFilter(c)}>
              {MEMORY_CATEGORY_LABELS[c]} {counts.get(c) ?? 0}
            </FilterChip>
          ))}
        </div>

        {rows.length === 0 ? (
          <Panel quiet className="p-8 text-center">
            <IconMemory className="mx-auto h-8 w-8 text-mist-500" />
            <p className="mt-2 text-sm text-mist-300">
              {memories.length === 0 ? "Nothing saved yet." : "No matches."}
            </p>
            <p className="mt-1 text-xs text-mist-500">
              Ask Veronica to remember something, or add an entry yourself.
            </p>
          </Panel>
        ) : (
          <div className="space-y-2">
            {rows.map((m) => (
              <Panel key={m.id} className="group p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="truncate text-sm font-medium text-mist-100">{m.title}</h3>
                      {m.pinned ? <Badge tone="violet">pinned</Badge> : null}
                      {m.sensitivity === "private" ? <Badge tone="ok">private</Badge> : null}
                    </div>
                    <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-[13px] text-mist-300">
                      {m.content}
                    </p>
                    <p className="mt-1.5 font-mono text-[10px] text-mist-600">
                      {MEMORY_CATEGORY_LABELS[m.category]} · {relativeTime(m.updatedAt)}
                      {m.tags.length > 0 ? ` · ${m.tags.join(", ")}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      className={cx(
                        "btn-quiet px-1.5 py-1",
                        m.pinned ? "text-violet-glow" : "text-mist-500",
                      )}
                      onClick={() => void toggleMemoryPin(m.id)}
                      aria-label={m.pinned ? "Unpin" : "Pin"}
                      title={m.pinned ? "Unpin" : "Pin"}
                    >
                      <IconPin className="h-4 w-4" />
                    </button>
                    <button
                      className="btn-quiet px-1.5 py-1 text-mist-500 hover:text-rose-danger"
                      onClick={() => void deleteMemory(m.id)}
                      aria-label="Delete memory"
                      title="Delete"
                    >
                      <IconTrash className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </Panel>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add memory"
        footer={
          <>
            <Button variant="quiet" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!title.trim() || !content.trim()}
              onClick={() => {
                void addMemory({
                  title,
                  content,
                  category,
                  tags: tags
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean),
                  private: isPrivate,
                  pinned,
                });
                reset();
                setOpen(false);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-mist-400" htmlFor="mem-title">
              Title
            </label>
            <Input
              id="mem-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Preferred meeting times"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-mist-400" htmlFor="mem-content">
              Content
            </label>
            <Textarea
              id="mem-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="What should Veronica remember?"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-mist-400" htmlFor="mem-category">
                Category
              </label>
              <select
                id="mem-category"
                className="field"
                value={category}
                onChange={(e) => setCategory(e.target.value as MemoryCategory)}
              >
                {MEMORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {MEMORY_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-mist-400" htmlFor="mem-tags">
                Tags (comma separated)
              </label>
              <Input
                id="mem-tags"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="work, travel"
              />
            </div>
          </div>
          <Toggle
            checked={isPrivate}
            onChange={setIsPrivate}
            label="Private"
            description="Private memories are routed to on-device inference only."
          />
          <Toggle checked={pinned} onChange={setPinned} label="Pin to the top" />
        </div>
      </Modal>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cx(
        "rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors",
        active
          ? "border-violet-glow/40 bg-violet-glow/15 text-violet-glow"
          : "border-white/10 text-mist-400 hover:text-mist-200",
      )}
    >
      {children}
    </button>
  );
}
