import { Suspense } from "react";
import { Search } from "lucide-react";
import { ShopActions } from "@/components/admin/shop-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getStores } from "@/lib/admin/queries";

export const metadata = { title: "Shops" };

const STATUS_COLORS: Record<string, string> = {
  active: "bg-emerald-100 text-emerald-800",
  suspended: "bg-red-100 text-red-800",
};

async function ShopsContent({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  const resolved = await searchParams;
  const search = resolved.search ?? "";
  const stores = await getStores(search);

  return (
    <>
      {/* Search */}
      <form className="flex max-w-md items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            name="search"
            placeholder="Search by shop name, city, owner, mobile…"
            defaultValue={search}
            className="pl-9"
          />
        </div>
        <Button type="submit" size="sm" variant="secondary">
          Search
        </Button>
      </form>

      {/* Table */}
      {stores.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No shops found{search ? ` matching "${search}"` : ""}.
        </div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Shop &amp; Location</TableHead>
                <TableHead className="hidden md:table-cell">
                  Owner &amp; Contact
                </TableHead>
                <TableHead className="hidden lg:table-cell">
                  GSTIN / DL
                </TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden sm:table-cell">Plan</TableHead>
                <TableHead className="hidden xl:table-cell">Users</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stores.map((store) => (
                <TableRow key={store.id}>
                  <TableCell>
                    <div className="font-medium">{store.name}</div>
                    {(store.city || store.state) && (
                      <div className="text-xs text-muted-foreground">
                        {[store.city, store.state].filter(Boolean).join(", ")}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-xs md:table-cell">
                    {store.owner_name && (
                      <div className="font-medium text-foreground">
                        {store.owner_name}
                      </div>
                    )}
                    <div className="text-muted-foreground">
                      {store.owner_email ?? "—"}
                    </div>
                    {store.mobile && (
                      <div className="text-muted-foreground">{store.mobile}</div>
                    )}
                  </TableCell>
                  <TableCell className="hidden font-mono text-[11px] lg:table-cell">
                    <div>{store.gstin || "No GSTIN"}</div>
                    {store.drug_license_no && (
                      <div className="text-muted-foreground">
                        DL: {store.drug_license_no}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className={`text-xs ${STATUS_COLORS[store.status] ?? ""}`}
                    >
                      {store.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden text-xs sm:table-cell">
                    {store.plan}
                  </TableCell>
                  <TableCell className="hidden text-xs text-muted-foreground xl:table-cell">
                    {store.users.length}
                  </TableCell>
                  <TableCell className="text-right">
                    <ShopActions store={store} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}

export default function AdminShopsPage(props: {
  searchParams: Promise<{ search?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Shops</h1>
        <p className="text-sm text-muted-foreground">
          Manage registered pharmacy stores.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-48 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <ShopsContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
