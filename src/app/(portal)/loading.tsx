// Skeleton shown while any portal page loads.
export default function Loading() {
  return (
    <div className="px-5 pb-10 pt-5 md:px-8" aria-busy="true" aria-label="Loading">
      <div className="skeleton mb-5 h-11 w-64 max-w-full" />
      <div className="skeleton h-96" />
    </div>
  );
}
