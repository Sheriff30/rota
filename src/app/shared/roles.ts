const LOOKS = ['bg-chart-2', 'bg-chart-4', 'bg-chart-5', 'bg-chart-3', 'bg-accent'] as const;

/** Each role has a colour of its own, in the order they come. */
export const colourOfRoles = (roles: readonly string[]) => {
  const known = [...new Set(roles)];
  return (role: string) => LOOKS[known.indexOf(role) % LOOKS.length] ?? LOOKS[0];
};
