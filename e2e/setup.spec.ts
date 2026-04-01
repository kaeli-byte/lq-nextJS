import { expect, test } from "@playwright/test";
import { createClient, type Session } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const supabaseStorageBucket = process.env.SUPABASE_STORAGE_BUCKET ?? "interview-assets";
const e2eEmail = process.env.E2E_SUPABASE_EMAIL ?? "";
const e2ePassword = process.env.E2E_SUPABASE_PASSWORD ?? "";
const e2eAccessToken = process.env.E2E_SUPABASE_ACCESS_TOKEN ?? "";
const e2eRefreshToken = process.env.E2E_SUPABASE_REFRESH_TOKEN ?? "";

const hasTokenSession = Boolean(e2eAccessToken && e2eRefreshToken);
const hasPasswordSession = Boolean(e2eEmail && e2ePassword);

const missingPrerequisites = [
  !supabaseUrl && "NEXT_PUBLIC_SUPABASE_URL",
  !supabaseAnonKey && "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  !supabaseServiceRoleKey && "SUPABASE_SERVICE_ROLE_KEY",
  !hasTokenSession &&
    !hasPasswordSession &&
    "E2E auth: provide E2E_SUPABASE_ACCESS_TOKEN + E2E_SUPABASE_REFRESH_TOKEN or E2E_SUPABASE_EMAIL + E2E_SUPABASE_PASSWORD",
].filter(Boolean) as string[];

const storageKey = supabaseUrl
  ? `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`
  : "sb-test-auth-token";

function createResumeDocx(targetPath: string, body: string) {
  execFileSync(
    "python3",
    [
      "-c",
      [
        "from docx import Document",
        "import sys",
        "doc = Document()",
        "for line in sys.argv[2].split('\\n'):",
        "    doc.add_paragraph(line)",
        "doc.save(sys.argv[1])",
      ].join("\n"),
      targetPath,
      body,
    ],
    { stdio: "pipe" },
  );
}

function extractUuid(label: string, text: string): string {
  const pattern = new RegExp(`${label}\\s+([0-9a-f-]{36})`, "i");
  const match = text.match(pattern);
  if (!match) {
    throw new Error(`Could not find ${label} in page text`);
  }
  return match[1];
}

async function selectSingle(
  table: string,
  query: string,
): Promise<Record<string, unknown>> {
  const response = await fetch(`${supabaseUrl}/rest/v1/${table}?${query}`, {
    headers: {
      apikey: supabaseServiceRoleKey,
      Authorization: `Bearer ${supabaseServiceRoleKey}`,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`PostgREST query failed for ${table}: ${response.status} ${await response.text()}`);
  }

  const rows = (await response.json()) as Array<Record<string, unknown>>;
  if (rows.length !== 1) {
    throw new Error(`Expected one ${table} row, found ${rows.length}`);
  }
  return rows[0];
}

async function downloadStorageObject(storagePath: string): Promise<string> {
  const response = await fetch(
    `${supabaseUrl}/storage/v1/object/${supabaseStorageBucket}/${storagePath}`,
    {
      headers: {
        apikey: supabaseServiceRoleKey,
        Authorization: `Bearer ${supabaseServiceRoleKey}`,
      },
    },
  );

  if (!response.ok) {
    throw new Error(`Storage download failed: ${response.status} ${await response.text()}`);
  }

  return await response.text();
}

async function createBrowserSession(): Promise<Session> {
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  if (hasTokenSession) {
    const restored = await supabase.auth.setSession({
      access_token: e2eAccessToken,
      refresh_token: e2eRefreshToken,
    });

    if (!restored.error && restored.data.session) {
      return restored.data.session;
    }

    const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${e2eAccessToken}`,
      },
    });

    if (!response.ok) {
      throw new Error(restored.error?.message || `Failed to fetch Supabase user: ${response.status}`);
    }

    const user = (await response.json()) as Session["user"];
    const [, payload] = e2eAccessToken.split(".");
    if (!payload) {
      throw new Error("Access token payload is missing");
    }

    const parsedPayload = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      exp?: number;
    };
    const expiresAt = parsedPayload.exp ?? Math.floor(Date.now() / 1000) + 3600;

    return {
      access_token: e2eAccessToken,
      refresh_token: e2eRefreshToken,
      token_type: "bearer",
      expires_at: expiresAt,
      expires_in: Math.max(expiresAt - Math.floor(Date.now() / 1000), 1),
      user,
    } as Session;
  }

  const signIn = await supabase.auth.signInWithPassword({
    email: e2eEmail,
    password: e2ePassword,
  });

  if (signIn.error || !signIn.data.session) {
    throw new Error(signIn.error?.message || "Failed to sign in to Supabase");
  }

  return signIn.data.session;
}

test.describe("Setup Interview real Supabase flow", () => {
  test.skip(
    missingPrerequisites.length > 0,
    `Missing full-stack E2E prerequisites: ${missingPrerequisites.join(", ")}`,
  );

  test("authenticates, uploads a resume, persists context, and starts a live session", async ({
    page,
  }) => {
    const session = await createBrowserSession();
    expect(session.access_token).toBeTruthy();

    const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${session.access_token}`,
      },
    });
    expect(userResponse.ok).toBeTruthy();

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "setup-e2e-"));
    const resumePath = path.join(tempDir, "resume.docx");
    const uniqueMarker = `setup-e2e-${Date.now()}`;
    const resumeBody = [
      "Hafid Example",
      "Career Narrative Architect Candidate",
      "Skills: Product strategy, Next.js, Supabase, AI voice systems",
      "Experience: Principal Builder at Example Labs (2022-Present)",
      `Impact: Launched ${uniqueMarker} to production with measurable hiring outcomes.`,
    ].join("\n");

    createResumeDocx(resumePath, resumeBody);

    const jdText = [
      "Company: Apex Robotics",
      "Role: Senior Product Designer",
      "Requirements:",
      "- Lead product strategy across AI interviewing experiences",
      "- Strong portfolio in conversational UX",
      "- Experience with React, Next.js, and Supabase",
      "Responsibilities:",
      "- Shape the candidate narrative and mock interview journey",
      "- Partner with engineering to ship production systems",
      `Reference: ${uniqueMarker}`,
    ].join("\n");

    try {
      await page.addInitScript(
        (data: [string, Session]) => {
          const [key, currentSession] = data;
          const parsedSession = currentSession as Session;
          window.localStorage.setItem(key, JSON.stringify(parsedSession));
          window.localStorage.setItem(`${key}-user`, JSON.stringify({ user: parsedSession.user }));
          window.localStorage.setItem("auth_token", parsedSession.access_token);
          window.localStorage.setItem("user_id", parsedSession.user.id);
          window.localStorage.setItem("user_email", parsedSession.user.email ?? "");
          window.localStorage.setItem(
            "user_name",
            parsedSession.user.user_metadata?.full_name ??
              parsedSession.user.user_metadata?.name ??
              parsedSession.user.email?.split("@")[0] ??
              "User",
          );
          window.localStorage.setItem(
            "user_avatar",
            parsedSession.user.user_metadata?.avatar_url ??
              parsedSession.user.user_metadata?.picture ??
              "",
          );
        },
        [storageKey, session] as [string, Session],
      );

      await page.goto("/setup");
      await expect(page.getByRole("heading", { name: "Setup Interview" })).toBeVisible();

      await page.locator('input[type="file"]').first().setInputFiles(resumePath);
      await page.getByRole("tab", { name: "Text" }).click();
      await page.getByPlaceholder("Paste the job description here...").fill(jdText);
      await page
        .getByPlaceholder("Optional custom setup instructions for this interview context")
        .fill("Focus on a concise but credible narrative arc.");

      await page.getByRole("button", { name: "Analyze Inputs" }).click();
      await expect(page.getByRole("button", { name: "Save Setup" })).toBeEnabled({
        timeout: 180_000,
      });

      const analyzedPageText = await page.locator("body").innerText();
      const resumeDocumentId = extractUuid("Resume document id", analyzedPageText);
      const jobDocumentId = extractUuid("Job document id", analyzedPageText);

      await expect(page.getByText("Hafid Example")).toBeVisible();
      await expect(page.getByText("Apex Robotics")).toBeVisible();
      await expect(page.getByText("Senior Product Designer")).toBeVisible();

      await page.getByRole("button", { name: "Save And Start Interview" }).click();
      await page.waitForURL(/\/interview\?context_id=.*agent_id=.*/, { timeout: 60_000 });
      await expect(page.getByText("Loaded Context")).toBeVisible();
      await expect(page.getByText("Session id")).toBeVisible({ timeout: 60_000 });

      const interviewUrl = new URL(page.url());
      const contextId = interviewUrl.searchParams.get("context_id");
      const agentId = interviewUrl.searchParams.get("agent_id");
      expect(contextId).toBeTruthy();
      expect(agentId).toBeTruthy();

      const interviewText = await page.locator("body").innerText();
      const sessionId = extractUuid("Session id", interviewText);

      const resumeDocument = await selectSingle(
        "documents",
        `id=eq.${resumeDocumentId}&select=id,user_id,kind,source_type,storage_path,raw_text`,
      );
      const jobDocument = await selectSingle(
        "documents",
        `id=eq.${jobDocumentId}&select=id,user_id,kind,source_type,storage_path,raw_text`,
      );
      const resumeProfile = await selectSingle(
        "profiles",
        `document_id=eq.${resumeDocumentId}&profile_type=eq.resume&select=id,user_id,name,headline`,
      );
      const jobProfile = await selectSingle(
        "profiles",
        `document_id=eq.${jobDocumentId}&profile_type=eq.job_description&select=id,user_id,company,role`,
      );
      const interviewContext = await selectSingle(
        "interview_contexts",
        `id=eq.${contextId}&select=id,user_id,resume_profile_id,job_profile_id,agent_id`,
      );
      const persistedSession = await selectSingle(
        "sessions",
        `id=eq.${sessionId}&select=id,user_id,context_id,agent_id,status`,
      );

      expect(resumeDocument.kind).toBe("resume");
      expect(resumeDocument.source_type).toBe("file");
      expect(String(resumeDocument.raw_text)).toContain(uniqueMarker);
      expect(String(resumeDocument.user_id)).toBe(session.user.id);
      expect(String(jobDocument.kind)).toBe("job_description");
      expect(String(jobDocument.source_type)).toBe("text");
      expect(String(jobDocument.raw_text)).toContain(uniqueMarker);
      expect(String(jobDocument.user_id)).toBe(session.user.id);
      expect(String(resumeProfile.name)).toContain("Hafid");
      expect(String(jobProfile.company)).toContain("Apex Robotics");
      expect(String(jobProfile.role)).toContain("Senior Product Designer");
      expect(String(interviewContext.resume_profile_id)).toBe(String(resumeProfile.id));
      expect(String(interviewContext.job_profile_id)).toBe(String(jobProfile.id));
      expect(String(interviewContext.agent_id)).toBe(agentId);
      expect(String(persistedSession.context_id)).toBe(contextId);
      expect(String(persistedSession.agent_id)).toBe(agentId);
      expect(String(persistedSession.status)).toContain("active");

      const storedResume = await downloadStorageObject(String(resumeDocument.storage_path));
      expect(storedResume.length).toBeGreaterThan(100);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
