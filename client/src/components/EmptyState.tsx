interface Props {
  message: string
  action?: { label: string; onClick: () => void }
}

export function EmptyState({ message, action }: Props) {
  return (
    <div className="text-center py-16 text-gray-500">
      <p className="text-base">{message}</p>
      {action && (
        <button
          onClick={action.onClick}
          className="mt-4 text-sm text-brand-600 hover:underline font-medium"
        >
          {action.label}
        </button>
      )}
    </div>
  )
}
