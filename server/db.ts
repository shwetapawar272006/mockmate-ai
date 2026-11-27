import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { config } from "./config.ts";

let dbInstance: DatabaseSync | null = null;

interface Migration {
  version: number;
  name: string;
  sql: string;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: "initial_schema",
    sql: `
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        full_name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'candidate',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

      CREATE TABLE IF NOT EXISTS user_profiles (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        target_role TEXT NOT NULL DEFAULT 'Full-Stack Software Engineer',
        experience_level TEXT NOT NULL DEFAULT 'Mid-Level (2-5 yrs)',
        target_company TEXT NOT NULL DEFAULT '',
        bio TEXT NOT NULL DEFAULT '',
        preferred_difficulty TEXT NOT NULL DEFAULT 'Intermediate',
        theme TEXT NOT NULL DEFAULT 'light',
        voice_enabled INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS resumes (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        filename TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        raw_text TEXT NOT NULL DEFAULT '',
        parsed_json TEXT NOT NULL,
        analysis_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_resumes_user ON resumes(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS job_descriptions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        resume_id TEXT REFERENCES resumes(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        company TEXT NOT NULL DEFAULT '',
        raw_text TEXT NOT NULL,
        analysis_json TEXT NOT NULL,
        match_score INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_jd_user ON job_descriptions(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS interviews (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        job_role TEXT NOT NULL,
        experience_level TEXT NOT NULL,
        target_company TEXT NOT NULL DEFAULT '',
        duration_minutes INTEGER NOT NULL DEFAULT 20,
        question_limit INTEGER NOT NULL DEFAULT 5,
        initial_difficulty TEXT NOT NULL DEFAULT 'Intermediate',
        current_difficulty TEXT NOT NULL DEFAULT 'Intermediate',
        pressure_mode INTEGER NOT NULL DEFAULT 0,
        voice_mode INTEGER NOT NULL DEFAULT 0,
        resume_id TEXT REFERENCES resumes(id) ON DELETE SET NULL,
        jd_id TEXT REFERENCES job_descriptions(id) ON DELETE SET NULL,
        project_context TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'in_progress',
        overall_score REAL,
        technical_score REAL,
        communication_score REAL,
        started_at TEXT NOT NULL DEFAULT (datetime('now')),
        completed_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_interviews_user ON interviews(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS interview_sessions (
        id TEXT PRIMARY KEY,
        interview_id TEXT NOT NULL UNIQUE REFERENCES interviews(id) ON DELETE CASCADE,
        active_question_index INTEGER NOT NULL DEFAULT 0,
        elapsed_seconds INTEGER NOT NULL DEFAULT 0,
        is_paused INTEGER NOT NULL DEFAULT 0,
        memory_summary_json TEXT NOT NULL DEFAULT '{}',
        difficulty_history_json TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS questions (
        id TEXT PRIMARY KEY,
        interview_id TEXT NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
        sequence_index INTEGER NOT NULL,
        question_type TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        topic TEXT NOT NULL,
        question_text TEXT NOT NULL,
        rationale TEXT NOT NULL DEFAULT '',
        is_followup INTEGER NOT NULL DEFAULT 0,
        parent_question_id TEXT REFERENCES questions(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_questions_interview ON questions(interview_id, sequence_index ASC);

      CREATE TABLE IF NOT EXISTS candidate_answers (
        id TEXT PRIMARY KEY,
        question_id TEXT NOT NULL UNIQUE REFERENCES questions(id) ON DELETE CASCADE,
        interview_id TEXT NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
        answer_text TEXT NOT NULL,
        input_mode TEXT NOT NULL DEFAULT 'text',
        duration_seconds INTEGER NOT NULL DEFAULT 0,
        words_per_minute INTEGER NOT NULL DEFAULT 0,
        pause_count INTEGER NOT NULL DEFAULT 0,
        filler_words_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_answers_interview ON candidate_answers(interview_id, created_at ASC);

      CREATE TABLE IF NOT EXISTS ai_evaluations (
        id TEXT PRIMARY KEY,
        answer_id TEXT NOT NULL UNIQUE REFERENCES candidate_answers(id) ON DELETE CASCADE,
        interview_id TEXT NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
        overall_score INTEGER NOT NULL,
        technical_correctness INTEGER NOT NULL,
        relevance INTEGER NOT NULL,
        completeness INTEGER NOT NULL,
        logical_structure INTEGER NOT NULL,
        clarity INTEGER NOT NULL,
        communication_quality INTEGER NOT NULL,
        practical_understanding INTEGER NOT NULL,
        star_json TEXT,
        strengths_json TEXT NOT NULL DEFAULT '[]',
        missing_concepts_json TEXT NOT NULL DEFAULT '[]',
        incorrect_statements_json TEXT NOT NULL DEFAULT '[]',
        improvements_json TEXT NOT NULL DEFAULT '[]',
        stronger_answer TEXT NOT NULL DEFAULT '',
        evidence_quotes_json TEXT NOT NULL DEFAULT '[]',
        adaptation_decision TEXT NOT NULL DEFAULT 'maintain',
        adaptation_reason TEXT NOT NULL DEFAULT '',
        next_difficulty TEXT NOT NULL DEFAULT 'Intermediate',
        token_usage_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_evals_interview ON ai_evaluations(interview_id, created_at ASC);

      CREATE TABLE IF NOT EXISTS skill_assessments (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        skill_name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Technical',
        mastery_score REAL NOT NULL DEFAULT 0,
        evidence_count INTEGER NOT NULL DEFAULT 1,
        last_assessed_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(user_id, skill_name)
      );
      CREATE INDEX IF NOT EXISTS idx_skills_user ON skill_assessments(user_id, mastery_score DESC);

      CREATE TABLE IF NOT EXISTS learning_roadmaps (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        interview_id TEXT REFERENCES interviews(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        summary TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_roadmaps_user ON learning_roadmaps(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS learning_tasks (
        id TEXT PRIMARY KEY,
        roadmap_id TEXT NOT NULL REFERENCES learning_roadmaps(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        day_number INTEGER NOT NULL,
        topic TEXT NOT NULL,
        task_title TEXT NOT NULL,
        description TEXT NOT NULL,
        resource_hint TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending',
        mastered INTEGER NOT NULL DEFAULT 0,
        completed_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_roadmap ON learning_tasks(roadmap_id, day_number ASC);

      CREATE TABLE IF NOT EXISTS coding_submissions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        interview_id TEXT REFERENCES interviews(id) ON DELETE SET NULL,
        problem_title TEXT NOT NULL,
        problem_json TEXT NOT NULL,
        language TEXT NOT NULL,
        source_code TEXT NOT NULL,
        execution_status TEXT NOT NULL DEFAULT 'sandbox_disabled',
        execution_output TEXT NOT NULL DEFAULT '',
        ai_review_json TEXT NOT NULL DEFAULT '{}',
        score INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_coding_user ON coding_submissions(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS performance_snapshots (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        interview_id TEXT NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
        overall_score REAL NOT NULL,
        technical_score REAL NOT NULL,
        communication_score REAL NOT NULL,
        accuracy_pct REAL NOT NULL,
        readiness_score REAL NOT NULL,
        recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_snapshots_user ON performance_snapshots(user_id, recorded_at ASC);
    `,
  },
];

function applyMigrations(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const appliedRows = db
    .prepare("SELECT version FROM schema_migrations")
    .all() as Array<{ version: number }>;
  const applied = new Set(appliedRows.map((r) => r.version));

  for (const migration of MIGRATIONS) {
    if (!applied.has(migration.version)) {
      db.exec("BEGIN");
      try {
        db.exec(migration.sql);
        db.prepare("INSERT INTO schema_migrations (version, name) VALUES (?, ?)").run(
          migration.version,
          migration.name
        );
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    }
  }
}

export function initDb(customPath?: string): DatabaseSync {
  const targetPath = customPath || config.dbPath;
  if (targetPath !== ":memory:") {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  const db = new DatabaseSync(targetPath);
  db.exec("PRAGMA foreign_keys = ON;");
  if (targetPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  applyMigrations(db);
  dbInstance = db;
  return db;
}

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    return initDb();
  }
  return dbInstance;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
