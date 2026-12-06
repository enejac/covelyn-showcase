# Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["Next.js App Router UI<br/>(server components + server actions)"]
  end

  subgraph Server["Next.js server (Node.js runtime)"]
    PX["proxy.ts<br/>session gate"]
    ACT["Server actions<br/>Zod validation"]
    SVC["Services<br/>RBAC · audit · transactions"]
    subgraph Domain["Pure domain core (no I/O)"]
      ENG["Commission engine"]
      CAR["Career ladder"]
      REC["Reconciliation"]
      MAT["Policy matching"]
      PAR["Statement parsing<br/>CSV / XLSX"]
      MON["Money: integer cents,<br/>basis points"]
    end
    CRY["AES-256-GCM field encryption<br/>+ keyed blind index"]
  end

  subgraph DB["PostgreSQL"]
    T["Tables"]
    TRG["Integrity triggers<br/>period lock · append-only audit ·<br/>immutable rule versions"]
    EXC["Exclusion constraint<br/>no overlapping rule validity"]
  end

  INS[("Insurer statement files")] --> ACT
  UI --> PX --> ACT --> SVC
  SVC --> Domain
  SVC --> CRY
  SVC --> T
  T --- TRG
  T --- EXC
```

## Monthly settlement flow

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant App
  participant Engine as Pure engine
  participant DB as PostgreSQL
  Admin->>App: Upload insurer statement (CSV/XLSX)
  App->>App: Parse with insurer's configured column layout (all-or-nothing)
  App->>DB: Store rows, match by insurer + normalised policy number
  App->>DB: Unmatched / ambiguous rows -> notifications
  Admin->>App: Link remaining rows to policies
  Admin->>App: Calculate draft
  App->>Engine: statements + versioned rules + ladder + prior advances
  Engine-->>App: settlement lines + expected commission per row
  App->>App: Reconcile stated vs expected per insurer (difference must be 0)
  Admin->>App: Confirm month (typed confirmation)
  App->>DB: Recalculate in same transaction, book career points, store SHA-256 checksum
  DB-->>DB: Triggers lock every row of the period from now on
```
