/** Age ratings as minimum ages (the server's AgeRatings.Choices); 0 = all ages. */
export const ageChoices = [0, 3, 6, 8, 10, 13, 15, 17, 18]

export function ageLabel(age: number): string {
	return age === 0 ? 'All ages' : `${age}+`
}
