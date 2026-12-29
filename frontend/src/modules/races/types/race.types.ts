export interface Race {
  id: number;
  name: string;
  description: string;
  imageUrl?: string;
  galponId: number;
}

export interface CreateRaceDto {
  name: string;
  description: string;
  imageUrl?: string;
}

export interface UpdateRaceDto {
  name?: string;
  description: string;
  imageUrl?: string;
}
