import { IssueStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/server/auth";

export const runtime = "nodejs";

const DATA_URL_RE = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !id.trim()) {
    return new NextResponse("Not found", { status: 404 });
  }

  const issue = await prisma.issueReport.findUnique({
    where: { id },
    select: {
      userId: true,
      status: true,
      photoDataUrl: true,
    },
  });

  if (!issue || !issue.photoDataUrl) {
    return new NextResponse("Not found", { status: 404 });
  }

  const isPublic =
    issue.status === IssueStatus.APPROVED ||
    issue.status === IssueStatus.RESOLVED;

  if (!isPublic) {
    const viewer = await getCurrentUser().catch(() => null);
    if (!viewer || (viewer.id !== issue.userId && viewer.role !== "ADMIN")) {
      return new NextResponse("Not found", { status: 404 });
    }
  }

  const match = DATA_URL_RE.exec(issue.photoDataUrl);
  if (!match) {
    return new NextResponse("Invalid image data", { status: 404 });
  }

  const contentType = match[1];
  const bytes = Buffer.from(match[2], "base64");

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": isPublic
        ? "public, max-age=86400, stale-while-revalidate=604800"
        : "private, max-age=3600",
    },
  });
}
