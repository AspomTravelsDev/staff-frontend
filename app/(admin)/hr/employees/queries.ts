import { cache } from "react";
import {
    getEmployees,
    getEmployeeStats,
    type Employee,
    type EmployeeStats,
} from "@/lib/api/employees";

export const getAllEmployees = cache(async (): Promise<Employee[]> => {
    const result = await getEmployees({ limit: 1000 });
    return result.items;
});

export const getStats = cache(async (): Promise<EmployeeStats> => {
    return getEmployeeStats();
});
