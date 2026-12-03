import AdventTabs from "@/components/advent/advent-tabs";

export default function AdventLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
      <div className="mb-6 flex justify-center sm:justify-end">
        <AdventTabs />
      </div>
      {children}
    </div>
  );
}
