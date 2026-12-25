import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { checkPromptAccess } from "@/lib/prompt-access";

// POST - Upvote a prompt
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { error: "unauthorized", message: "You must be logged in" },
        { status: 401 }
      );
    }

    const { id: promptId } = await params;

    // Check if prompt exists
    const prompt = await db.prompt.findUnique({
      where: { id: promptId },
      select: { isPrivate: true, authorId: true },
    });

    const denied = await checkPromptAccess(prompt);
    if (denied) return denied;

    const sessionUser = session.user as { id: string; role?: string };
    const isAdmin = sessionUser.role === "ADMIN";

    if (isAdmin) {
      // Admins may upvote the same prompt up to 5x per day
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const todaysVotes = await db.promptVote.count({
        where: {
          userId: sessionUser.id,
          promptId,
          createdAt: { gte: startOfDay },
        },
      });
      if (todaysVotes >= 5) {
        return NextResponse.json(
          { error: "daily_vote_limit", message: "Tageslimit erreicht: maximal 5 Votes pro Bild und Tag" },
          { status: 400 }
        );
      }
    } else {
      // Regular users may upvote a prompt once
      const existing = await db.promptVote.findFirst({
        where: { userId: sessionUser.id, promptId },
      });
      if (existing) {
        return NextResponse.json(
          { error: "already_voted", message: "You have already upvoted this prompt" },
          { status: 400 }
        );
      }
    }

    // Create vote
    await db.promptVote.create({
      data: {
        userId: session.user.id,
        promptId,
      },
    });

    // Get updated vote count
    const voteCount = await db.promptVote.count({
      where: { promptId },
    });

    return NextResponse.json({ voted: true, voteCount });
  } catch (error) {
    console.error("Vote error:", error);
    return NextResponse.json(
      { error: "server_error", message: "Something went wrong" },
      { status: 500 }
    );
  }
}

// DELETE - Remove upvote from a prompt
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { error: "unauthorized", message: "You must be logged in" },
        { status: 401 }
      );
    }

    const { id: promptId } = await params;

    const prompt = await db.prompt.findUnique({
      where: { id: promptId },
      select: { isPrivate: true, authorId: true },
    });

    const denied = await checkPromptAccess(prompt);
    if (denied) return denied;

    // Delete vote
    await db.promptVote.deleteMany({
      where: {
        userId: session.user.id,
        promptId,
      },
    });

    // Get updated vote count
    const voteCount = await db.promptVote.count({
      where: { promptId },
    });

    return NextResponse.json({ voted: false, voteCount });
  } catch (error) {
    console.error("Unvote error:", error);
    return NextResponse.json(
      { error: "server_error", message: "Something went wrong" },
      { status: 500 }
    );
  }
}
