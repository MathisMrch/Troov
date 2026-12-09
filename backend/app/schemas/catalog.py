from pydantic import BaseModel, Field


class CatalogIn(BaseModel):
    """Création / renommage d'une catégorie ou d'une marque."""
    name: str = Field(min_length=1, max_length=60)


class CatalogOut(BaseModel):
    id: int
    name: str
    slug: str


class ConditionIn(BaseModel):
    """Création / renommage d'un état (champ `label` en base)."""
    label: str = Field(min_length=1, max_length=60)


class ConditionOut(BaseModel):
    id: int
    label: str
    slug: str