import { createStarterState } from "../src/domain/starterState.js";
import { createGroup, createStudent, createClassLogRow, createGrade, createClassSchedule } from "../src/domain/ids.js";
export function jornadaExample() {
  const s = createStarterState({
    settings: {
      dataVersion: 2,
      asOfDate: "2026-12-12",
      selectedMonth: "2026-12-01",
      onboardingVersion: 2,
      hourlyRate: 90,
    },
  });
  s.groups = ["Álgebra · 3º A", "Geometría · 2º B", "Cálculo · 5º A"].map((name, i) =>
    createGroup({
      name,
      id: "g" + i,
      subject: "Matemáticas",
      color: ["jade", "ocre", "indigo"][i],
      weeklySchedule: [{ id: "slot" + i, dayOfWeek: 6, startTime: ["10:00", "12:30", "16:00"][i], durationHours: 1.5 }],
    }),
  );
  s.students = [
    "Ana López",
    "Diego Mendoza",
    "Elena Castro",
    "Luis Romero",
    "Renata Ávila",
    "Sofía Ruiz",
    "Hugo Sánchez",
    "Mía Cruz",
    "Andrea Ríos",
    "Julián Torres",
    "Valeria Castillo",
    "Luna García",
    "Bruno Soto",
    "Mariana Silva",
    "Mateo Martínez",
    "Sebastián Díaz",
    "Alma Pérez",
    "Daniel Luna",
  ].map((fullName, i) =>
    createStudent({
      id: "s" + i,
      fullName,
      groupIds: ["g" + Math.floor(i / 6)],
      code: "AL-" + (101 + i),
      isIndividual: i % 4 === 0,
      avatarId: ["cat", "fox", "frog", "rabbit", "bear", "dog"][i % 6],
    }),
  );
  s.classSchedules = [
    createClassSchedule({
      id: "one",
      format: "individual",
      studentId: "s8",
      startDate: "2026-12-12",
      startTime: "18:00",
      durationHours: 1,
    }),
  ];
  for (const [n, date] of ["2026-11-21", "2026-11-28", "2026-12-05"].entries())
    s.students.forEach((a, i) => {
      let g = Math.floor(i / 6),
        abs = (n + i) % 11 === 0,
        paid = !abs && (i + n) % 4 !== 0;
      s.classLog.push(
        createClassLogRow({
          id: "r" + n + "s" + i,
          classDate: date,
          startTime: s.groups[g].weeklySchedule[0].startTime,
          groupId: "g" + g,
          studentId: a.id,
          classStatus: "Completed",
          attendance: abs ? "A" : "P",
          hours: 1.5,
          appliedHourlyRate: 90,
          appliedCharge: abs ? 0 : 135,
          amountPaid: paid ? 135 : 0,
          paymentDate: paid ? date : null,
          paymentMethod: paid ? "Transfer" : "",
          paymentState: paid ? "Paid" : "Pending",
        }),
      );
      if (!abs)
        s.grades.push(
          createGrade({
            id: "m" + n + "s" + i,
            studentId: a.id,
            date,
            assessment: ["Práctica", "Ejercicios", "Repaso"][n],
            score: 6 + ((i + n) % 5),
            maxScore: 10,
          }),
        );
    });
  return s;
}
