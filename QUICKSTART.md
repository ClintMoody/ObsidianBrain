# ObsidianBrain Quick Start Guide

> Your Open Brain thoughts, browsable and editable in Obsidian.

---

## What You Have

ObsidianBrain syncs your Open Brain database (Supabase) into a local Obsidian vault. Every thought becomes a Markdown note with metadata, wikilinks, and graph connections.

**Vault structure:**
```
your-vault/
  Thoughts/
    Observations/     # What you've noticed or learned
    Tasks/             # Action items and to-dos
    Ideas/             # Creative sparks and proposals
    References/        # Facts, locations, specs
    PersonNotes/       # Notes about specific people
  Topics/              # Auto-generated index notes (one per topic)
  People/              # Auto-generated index notes (one per person)
  Documents/           # Imported files
  Canvas/              # Visual network maps
  _sync/               # Internal sync state (hidden from Obsidian)
```

---

## Setup

1. Clone the repo and install dependencies:
   ```bash
   git clone https://github.com/ClintMoody/ObsidianBrain.git
   cd ObsidianBrain
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in your Supabase credentials.

3. Edit `.obsidianbrain.yaml` — set `vault.path` to where you want your Obsidian vault.

4. Initialize the vault:
   ```bash
   npm run init
   ```

5. Pull your thoughts:
   ```bash
   npm run full
   ```

6. Open the vault folder in Obsidian.

---

## Exploring Your Knowledge

### Graph View
Press `Cmd+G` (or `Ctrl+G`) to open the graph view. Every thought is a node. Topics and people are hubs that connect related thoughts. Nodes are color-coded by type.

### Wikilinks
Inside each thought, topics appear as `[[Topic Name]]` links. Click any link to jump to that topic's index note. Same for `[[Person Name]]` links.

### Search
Press `Cmd+Shift+F` for vault-wide search. Covers both content and frontmatter properties.

### Canvases
Open files in the `Canvas/` folder for visual node-and-edge diagrams of your topic and people networks.

---

## Everyday Commands

| Command | What it does |
|---------|-------------|
| `npm run full` | **The one you'll use most.** Pull + documents + relink in one shot. |
| `npm run pull` | Pull new/updated thoughts from Supabase into the vault. |
| `npm run push` | Push edits you've made in Obsidian back to Supabase. |
| `npm run mirror` | Bidirectional sync. Deletions ignored (safest). |
| `npm run sync` | Bidirectional sync. Deletions propagate (use with care). |
| `npm run documents` | Re-sync external documents into the vault. |
| `npm run relink` | Regenerate topic/people index notes and canvas files. |
| `npm run status` | Show sync state: last sync time, counts. |
| `npm run stats` | Show Open Brain thought counts from Supabase. |

### Dry Run
Add `-- --dry-run` to preview without writing:
```bash
npm run pull -- --dry-run
```

---

## Sync Modes

| Mode | Direction | Deletions | Best for |
|------|-----------|-----------|----------|
| **pull** | Supabase -> Vault | N/A | First sync, read-only browsing |
| **push** | Vault -> Supabase | N/A | Sending edits back |
| **mirror** | Both ways | Ignored | Daily use (safe default) |
| **sync** | Both ways | Propagated | Full two-way sync (careful) |

**Recommendation:** Use `mirror` for day-to-day. Use `sync` only when you intentionally want deletions to propagate.

---

## Tips

- **Don't edit files in `Topics/`, `People/`, or `Canvas/`** — they're auto-generated and will be overwritten on the next `relink`.
- **Edit thoughts freely** in the `Thoughts/` folders. Your changes persist through syncs.
- **The `_sync/` folder** tracks what's been synced. Don't delete it or you'll trigger a full re-sync.
- **Graph view filters:** In Obsidian's graph settings, filter by folder or tag to reduce noise.
- **Conflict strategy** is set to `ask` by default. Change to `prefer-local` or `prefer-remote` in `.obsidianbrain.yaml` for unattended syncs.

---

## Color System

Every note has a colored callout banner showing its type. The same colors appear in the graph view, file explorer, and search results.

| Type | Color | Icon |
|------|-------|------|
| Observation | Blue | Eye |
| Task | Orange-red | Check circle |
| Idea | Green | Lightbulb |
| Reference | Purple | Bookmark |
| Person Note | Gold | User |
| Topic Index | Indigo | Hash |
| Person Index | Warm orange | User |

The CSS snippet and graph color groups are auto-configured during `npm run init`.
