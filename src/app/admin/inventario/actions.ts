"use server";
import { redirect } from "next/navigation";
export async function receiveAction(_form:FormData) { redirect("/admin/entradas"); }
