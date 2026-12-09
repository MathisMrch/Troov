from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class UserOut(BaseModel):
    """Utilisateur tel que l'attend le frontend (cf. publicUser du mock)."""
    id: str = Field(alias="_id")
    username: str
    email: Optional[str] = None      # uniquement pour l'utilisateur connecté lui-même
    firstName: str = ""
    lastName: str = ""
    bio: str = ""
    city: str = ""
    interests: list[str] = []        # noms de catégories
    createdAt: datetime


class UserProfile(UserOut):
    followersCount: int = 0
    followingCount: int = 0
    listingsCount: int = 0
    isFollowing: bool = False


class UserUpdate(BaseModel):
    """Corps de PATCH /users/me : seuls les champs envoyés sont modifiés ("" ou [] supprime le champ)."""
    model_config = ConfigDict(str_strip_whitespace=True)

    username: Optional[str] = Field(None, min_length=3, max_length=30)
    firstName: Optional[str] = Field(None, max_length=100)
    lastName: Optional[str] = Field(None, max_length=100)
    bio: Optional[str] = Field(None, max_length=500)
    city: Optional[str] = Field(None, max_length=100)
    interests: Optional[list[str | int]] = Field(None, max_length=50, description="Noms, slugs ou ids de catégories")
