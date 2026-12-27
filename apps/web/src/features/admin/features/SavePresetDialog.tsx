import { zodResolver } from '@hookform/resolvers/zod'
import { Save } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { ApiError } from '@/lib/api/errors'
import { useCreatePreset } from './queries'

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(60, 'Use 60 characters or fewer'),
  description: z.string().trim().max(300, 'Use 300 characters or fewer'),
})
type Values = z.infer<typeof schema>

/** Saves what is on and off right now under a name such as "Review 1". */
export function SavePresetDialog() {
  const [open, setOpen] = useState(false)
  const create = useCreatePreset()
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', description: '' },
  })

  const save = (values: Values) =>
    create.mutate(values, {
      onSuccess: () => {
        toast(`Saved the preset ${values.name}`)
        setOpen(false)
        reset()
      },
      onError: (error) => {
        if (error instanceof ApiError && error.fieldErrors.name) {
          setError('name', { message: error.fieldErrors.name })
        } else {
          toast.error('The preset could not be saved')
        }
      },
    })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          <Save /> Save current state
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save as a preset</DialogTitle>
          <DialogDescription>
            Remembers which features are on right now, so you can come back to this state in one
            click.
          </DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={handleSubmit(save)} className="grid gap-3">
          <TextField label="Name" error={errors.name?.message} {...register('name')} />
          <TextField
            label="Description (optional)"
            error={errors.description?.message}
            {...register('description')}
          />
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              Save preset
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
