import { Suspense } from "react";
import ProjectClient from "./ProjectClient";

type PageProps = {
  params: Promise<{
    id: string;
  }>;
};

export default function ProjectPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#0b1120] flex items-center justify-center text-slate-300">
          Loading project...
        </main>
      }
    >
      <ProjectContent params={params} />
    </Suspense>
  );
}

async function ProjectContent({ params }: { params: PageProps["params"] }) {
  const { id } = await params;

  return <ProjectClient id={id} />;
}
