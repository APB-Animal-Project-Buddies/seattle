import { NextResponse } from "next/server";
import { graphql } from "@/lib/nhost";

export const dynamic = "force-dynamic";

const EMAIL_PATTERN = /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]+$/;
const MAX_EMAIL = 254;
const MAX_NAME = 200;
const MAX_PROJECTS = 100;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * Mailing list signup, optionally with the projects the person wants to help on.
 *
 * POST /api/signup  { email, name?, projects?: project_handle[] }
 *
 * Saved to the mailing_list_signups table in Nhost. Signing up again with the same
 * email updates the existing row. The response is the same either way, so it can't be
 * used to check whether someone is on the list.
 */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    return fail("Invalid request", 400);
  }

  // Honeypot: a field hidden from people. Look successful so bots don't adapt.
  if (body.website) return NextResponse.json({ ok: true });

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (email.length > MAX_EMAIL || !EMAIL_PATTERN.test(email)) {
    return fail("Please enter a valid email address.", 400);
  }

  const name = typeof body.name === "string" ? body.name.trim().slice(0, MAX_NAME) || null : null;

  const requested = body.projects ?? [];
  if (
    !Array.isArray(requested) ||
    requested.length > MAX_PROJECTS ||
    !requested.every((handle): handle is string => typeof handle === "string")
  ) {
    return fail("Invalid project selection", 400);
  }

  try {
    let handles: string[] = [];
    if (requested.length > 0) {
      // Keep only real, listed projects. One retired while the page was open is
      // dropped rather than failing the whole signup.
      const known = await graphql<{ projects: Array<{ project_handle: string }> }>(
        `query KnownProjects($handles: [String!]!) {
          projects(
            where: { project_handle: { _in: $handles }, deprecated: { _eq: false } }
            order_by: { project_handle: asc }
          ) {
            project_handle
          }
        }`,
        { useAdminSecret: true, variables: { handles: requested } }
      );
      if (known.errors?.length || !known.data) {
        throw new Error(known.errors?.[0]?.message ?? "No data from project lookup");
      }
      handles = known.data.projects.map((project) => project.project_handle);
    }

    // On a repeat signup, blanks don't erase what the person told us before.
    const updateColumns = ["updated_at"];
    if (name) updateColumns.push("name");
    if (handles.length > 0) updateColumns.push("project_handles");

    const saved = await graphql<{ insert_mailing_list_signups_one: { id: string } | null }>(
      `mutation SignUp($object: mailing_list_signups_insert_input!) {
        insert_mailing_list_signups_one(
          object: $object
          on_conflict: {
            constraint: mailing_list_signups_email_key
            update_columns: [${updateColumns.join(", ")}]
          }
        ) {
          id
        }
      }`,
      {
        useAdminSecret: true,
        variables: {
          object: { email, name, project_handles: handles, updated_at: new Date().toISOString() },
        },
      }
    );
    if (saved.errors?.length || !saved.data?.insert_mailing_list_signups_one) {
      throw new Error(saved.errors?.[0]?.message ?? "Signup was not saved");
    }
  } catch (error) {
    console.error("Signup failed:", error instanceof Error ? error.message : error);
    return fail("Something went wrong on our end. Please try again.", 500);
  }

  return NextResponse.json({ ok: true });
}
