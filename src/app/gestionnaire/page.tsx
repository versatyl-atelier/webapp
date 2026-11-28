import { notFound } from "next/navigation";

import { getPeople, getStatuts } from "@/actions/accounts";
import { PeopleTable } from "@/components/PeopleTable";
import { MANAGER_PATH } from "@/constants/auth";
import { Role } from "@/generated/prisma/enums";
import { requireActiveSession } from "@/lib/session";

export default async function Page() {
  const session = await requireActiveSession(MANAGER_PATH);
  if (session.role !== Role.manager) {
    notFound();
  }
  const [people, statuts] = await Promise.all([getPeople(), getStatuts()]);

  return (
    <div className="p-4">
      <PeopleTable
        people={people}
        statuts={statuts}
        currentUserId={session.userId}
      />
    </div>
  );
}
