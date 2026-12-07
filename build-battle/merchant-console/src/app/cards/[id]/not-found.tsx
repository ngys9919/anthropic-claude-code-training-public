import Link from "next/link"

export default function CardNotFound() {
  return (
    <div className="p-4 sm:p-6">
      <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-50">
        Card not found
      </h1>
      <p className="mt-1 text-sm text-gray-500">
        No card has that ID. Cards issued in this session are lost when the
        console restarts, so a link from an earlier session may no longer work.
      </p>
      <Link
        href="/cards"
        className="mt-4 inline-block text-sm font-medium text-blue-600 hover:underline dark:text-blue-500"
      >
        Back to all cards
      </Link>
    </div>
  )
}
