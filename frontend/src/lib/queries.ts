"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, errorMessage, type Paginated } from "./api";
import type {
  Appointment, AppointmentDetail, AvailabilityResponse, Category, Customer, Professional, Service,
} from "./types";

export const qk = {
  services: ["services"] as const,
  categories: ["categories"] as const,
  professionals: ["professionals"] as const,
  customers: (q: string, page = 1) => ["customers", q, page] as const,
  customer: (id: string) => ["customer", id] as const,
  appointments: (params: Record<string, string | undefined>) => ["appointments", params] as const,
  appointment: (id: string) => ["appointment", id] as const,
  dashboard: (date: string) => ["dashboard", date] as const,
};

export function useServices() {
  return useQuery({
    queryKey: qk.services,
    queryFn: () => api<Paginated<Service>>("/services/", { query: { page_size: 200, ordering: "sort_order" } }).then((r) => r.results),
  });
}

export function useCategories() {
  return useQuery({ queryKey: qk.categories, queryFn: () => api<Category[]>("/service-categories/") });
}

export function useProfessionals() {
  return useQuery({
    queryKey: qk.professionals,
    queryFn: () => api<Paginated<Professional>>("/professionals/", { query: { page_size: 200 } }).then((r) => r.results),
  });
}

export function useCustomers(q: string, page = 1) {
  return useQuery({
    queryKey: qk.customers(q, page),
    queryFn: () => api<Paginated<Customer>>("/customers/", { query: { q, page, page_size: 25 } }),
    placeholderData: keepPreviousData,
  });
}

export function useAppointments(params: Record<string, string | undefined>, enabled = true) {
  return useQuery({
    queryKey: qk.appointments(params),
    queryFn: () => api<Paginated<Appointment>>("/appointments/", { query: { page_size: 200, ...params } }),
    placeholderData: keepPreviousData,
    enabled,
    refetchInterval: 60_000,
  });
}

export function useAppointment(id: string | null) {
  return useQuery({
    queryKey: qk.appointment(id ?? ""),
    queryFn: () => api<AppointmentDetail>(`/appointments/${id}/`),
    enabled: !!id,
  });
}

export function useAvailability(params: { date?: string; services: string[]; professional?: string; exclude?: string }, enabled = true) {
  return useQuery({
    queryKey: ["availability", params],
    queryFn: () =>
      api<AvailabilityResponse>("/availability/", {
        query: {
          date: params.date, services: params.services.join(","), professional: params.professional || "any",
          exclude_appointment: params.exclude,
        },
      }),
    enabled: enabled && !!params.date && params.services.length > 0,
  });
}

/** Invalida tudo que depende de agendamentos. */
export function useInvalidateAgenda() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["appointments"] }),
      qc.invalidateQueries({ queryKey: ["appointment"] }),
      qc.invalidateQueries({ queryKey: ["dashboard"] }),
      qc.invalidateQueries({ queryKey: ["availability"] }),
      qc.invalidateQueries({ queryKey: ["customers"] }),
      qc.invalidateQueries({ queryKey: ["finance"] }),
    ]);
}

export function useAppointmentAction() {
  const invalidate = useInvalidateAgenda();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, body }: { id: string; action: string; body?: unknown }) =>
      api<AppointmentDetail>(`/appointments/${id}/${action}/`, { method: "POST", body: body ?? {} }),
    onSuccess: (data) => {
      qc.setQueryData(qk.appointment(data.id), data);
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
}
