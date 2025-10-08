export type FamilyCoachResponse = {
  mood_tip: string;
  family_task: string;
  dialogue_suggestion: string;
  safety_flag?: boolean;
};

export type NFTRenderResponse = {
  style: "Dark-Tech" | "Aurora" | "Golden Balance";
  prompt: string;
  size: string;
  background: string;
  layers: string[];
  c2pa?: boolean;
};

export type MentorPlanResponse = {
  day_number: number;
  focus: string;
  tasks: string[];
  quote?: string;
};
