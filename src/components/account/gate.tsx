import { redirect } from "next/navigation";
import { currentCustomer, type Customer } from "@/server/customer-auth";

/** For account sub-pages: the signed-in customer, or a redirect to the sign-in page. */
export async function requireCustomerPage(): Promise<Customer> {
  const me = await currentCustomer();
  if (!me) redirect("/account");
  return me;
}
