import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { z } from "zod";
import { importMediaList } from "@/lib/local-media-import";

const bodySchema = z.object({
  images: z
    .array(
      z
        .string()
        .min(1)
        .max(2000)
        .refine(
          (u) => u.startsWith("/api/media/") || u.startsWith("https://") || u.startsWith("http://"),
          "Invalid image URL"
        )
    )
    .max(30),
});

// PUT - set the ordered list of reference images for a prompt (admin only)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user) {
      return NextResponse.json(
        { error: "unauthorized", message: "Authentication required" },
        { status: 401 }
      );
    }

    if (session.user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "forbidden", message: "Admin access required" },
        { status: 403 }
      );
    }

    const { id } = await params;
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "invalid_request", message: parsed.error.issues[0]?.message || "Invalid body" },
        { status: 400 }
      );
    }

    const prompt = await db.prompt.findUnique({ where: { id }, select: { id: true } });
    if (!prompt) {
      return NextResponse.json(
        { error: "not_found", message: "Prompt not found" },
        { status: 404 }
      );
    }

    // Always import reference images into local storage instead of hotlinking
    let localImages: string[];
    try {
      localImages = await importMediaList(parsed.data.images);
    } catch (error) {
      return NextResponse.json(
        { error: "media_import_failed", message: error instanceof Error ? error.message : "Could not import media" },
        { status: 400 }
      );
    }

    const updated = await db.prompt.update({
      where: { id },
      data: { referenceImages: localImages },
      select: { referenceImages: true },
    });

    return NextResponse.json({ success: true, referenceImages: updated.referenceImages });
  } catch (error) {
    console.error("Reference images update error:", error);
    return NextResponse.json(
      { error: "server_error", message: "Failed to update reference images" },
      { status: 500 }
    );
  }
}
