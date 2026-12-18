import { prisma } from "@/lib/prisma";
import { handleError } from "@/lib/errors";

export async function GET() {
  try {
    const [categories, recentRuns] = await Promise.all([
      prisma.craftingCategory.findMany({
        select: { id: true, name: true, sortOrder: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      }),
      prisma.craftingRun.findMany({
        select: { id: true, categoryId: true, title: true, date: true },
        orderBy: [{ date: "desc" }, { id: "desc" }],
        take: 30,
      }),
    ]);

    return Response.json({
      data: {
        categories,
        recentRuns: recentRuns.map((r) => ({
          id: r.id,
          categoryId: r.categoryId,
          title: r.title,
          date: r.date.toISOString().slice(0, 10),
        })),
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
