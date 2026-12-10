import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { useState, type MouseEvent, type ReactNode } from 'react'
import { TableFooter } from '@/components/table/TableFooter'
import { ErrorState } from '@/components/ErrorState'
import { FilterBar } from '@/components/FilterBar'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    /** Right-aligned with tabular figures. */
    numeric?: boolean
    /** The cell has a second line (an email under a name), so rows are 52 px tall. */
    twoLine?: boolean
  }
}

interface DataTableProps<T> {
  columns: ColumnDef<T, unknown>[]
  data: T[]
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  /** Rendered when there are no rows at all. */
  empty: ReactNode
  searchLabel?: string
  searchPlaceholder?: string
  /** Extra filter controls shown beside the search box. */
  filters?: ReactNode
  pageSize?: number
  /**
   * Opens a row's detail view. When set, the whole row is clickable; a link in the row stays for
   * keyboard users, and clicks on links, buttons and menus inside the row are left alone.
   */
  onRowClick?: (row: T) => void
  /** Shown beside the search box when the page's own filters are active. */
  filtersActive?: boolean
  onClearFilters?: () => void
}

export function DataTable<T>({
  columns,
  data,
  loading,
  error,
  onRetry,
  empty,
  searchLabel,
  searchPlaceholder,
  filters,
  pageSize = 20,
  onRowClick,
  filtersActive,
  onClearFilters,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>([])
  const [globalFilter, setGlobalFilter] = useState('')
  // TanStack Table returns unmemoizable functions; this is expected and safe here.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize } },
  })

  const rows = table.getRowModel().rows
  const tall = columns.some((c) => c.meta?.twoLine)
  const clearAll = () => {
    setGlobalFilter('')
    onClearFilters?.()
  }
  const openRow = (event: MouseEvent, row: T) => {
    if (!onRowClick || (event.target as HTMLElement).closest('a, button, input, [role="menuitem"]'))
      return
    onRowClick(row)
  }
  const headerGroups = table.getHeaderGroups()
  const showToolbar = data.length > 0 || Boolean(filters) || Boolean(searchLabel)

  const tableHead = (
    <TableHeader>
      {headerGroups.map((group) => (
        <TableRow key={group.id} className="hover:bg-surface-muted">
          {group.headers.map((header) => {
            const sorted = header.column.getIsSorted()
            const numeric = header.column.columnDef.meta?.numeric
            return (
              <TableHead
                key={header.id}
                data-numeric={numeric}
                aria-sort={
                  sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined
                }
              >
                {header.column.getCanSort() ? (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 hover:text-text"
                    onClick={header.column.getToggleSortingHandler()}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                    {sorted === 'asc' ? (
                      <ArrowUp className="size-3.5" />
                    ) : sorted === 'desc' ? (
                      <ArrowDown className="size-3.5" />
                    ) : (
                      <ArrowUpDown className="size-3.5 text-text-muted/50" />
                    )}
                  </button>
                ) : (
                  flexRender(header.column.columnDef.header, header.getContext())
                )}
              </TableHead>
            )
          })}
        </TableRow>
      ))}
    </TableHeader>
  )

  let body: ReactNode
  if (loading) {
    body = (
      <div className="space-y-px p-3" role="status" aria-label="Loading">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    )
  } else if (error) {
    body = <ErrorState onRetry={onRetry} />
  } else if (data.length === 0) {
    // The columns stay visible, so an empty table still shows what it will hold.
    body = (
      <>
        <div className="hidden md:block">
          <Table>{tableHead}</Table>
        </div>
        {empty}
      </>
    )
  } else if (rows.length === 0) {
    body = <p className="px-4 py-10 text-base text-text-muted">No results match your search.</p>
  } else {
    body = (
      <>
        {/* 768px and up: a regular table */}
        <div className="hidden md:block">
          <Table>
            {tableHead}
            <TableBody>
              {rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-tall={tall}
                  data-state={row.getIsSelected() ? 'selected' : undefined}
                  className={onRowClick ? 'cursor-pointer' : undefined}
                  onClick={onRowClick ? (e) => openRow(e, row.original) : undefined}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} data-numeric={cell.column.columnDef.meta?.numeric}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {/* Below 768px: stacked rows, the first cell as the title */}
        <ul className="divide-y divide-border md:hidden">
          {rows.map((row) => {
            return (
              <li
                key={row.id}
                className={cn('space-y-1.5 px-4 py-3', onRowClick && 'cursor-pointer')}
                onClick={onRowClick ? (e) => openRow(e, row.original) : undefined}
              >
                {row.getVisibleCells().map((cell, index) => {
                  const header = cell.column.columnDef.header
                  const content = flexRender(cell.column.columnDef.cell, cell.getContext())
                  if (index === 0) return <div key={cell.id}>{content}</div>
                  return (
                    <div key={cell.id} className="flex justify-between gap-3 text-base">
                      {typeof header === 'string' && (
                        <span className="text-text-muted">{header}</span>
                      )}
                      <span className="text-right">{content}</span>
                    </div>
                  )
                })}
              </li>
            )
          })}
        </ul>
        <TableFooter
          page={table.getState().pagination.pageIndex}
          pageSize={table.getState().pagination.pageSize}
          total={table.getFilteredRowModel().rows.length}
          onPrevious={() => table.previousPage()}
          onNext={() => table.nextPage()}
        />
      </>
    )
  }

  return (
    <div className="overflow-clip rounded-md border border-border bg-surface">
      {showToolbar && !loading && !error && (
        <FilterBar
          search={globalFilter}
          onSearchChange={setGlobalFilter}
          searchLabel={searchLabel}
          searchPlaceholder={searchPlaceholder}
          disabled={data.length === 0}
          hasActiveFilters={globalFilter !== '' || Boolean(filtersActive)}
          onClear={clearAll}
        >
          {filters}
        </FilterBar>
      )}
      {body}
    </div>
  )
}
