'use client'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import PolicyPage from '@/components/pages/PolicyPage'

export default function PurchasePolicy({ slug, label }: { slug: string; label: string }) {
  return (
    <Dialog>
      <DialogTrigger type="button" className="underline">
        {label}
      </DialogTrigger>
      <DialogContent className="max-h-[80dvh] overflow-auto sm:max-w-2xl" aria-describedby={undefined}>
        <DialogTitle className="sr-only">{label}</DialogTitle>
        <PolicyPage slug={slug} />
      </DialogContent>
    </Dialog>
  )
}
