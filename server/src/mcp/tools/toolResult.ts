import { ZodError } from "zod";
import { ServiceError } from "../../services/techpack.service.js";

export function mcpSuccess(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

export function mcpError(error: unknown) {
  if (error instanceof ZodError) {
    const details = error.issues
      .map((issue) => {
        const path = issue.path.length > 0 ? issue.path.join(".") : "input";
        return `${path}: ${issue.message}`;
      })
      .join("; ");
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: `Validation error: ${details}`,
        },
      ],
    };
  }

  if (error instanceof ServiceError) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: error.message,
        },
      ],
    };
  }

  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text:
          error instanceof Error
            ? error.message
            : "An unexpected error occurred while executing the tool.",
      },
    ],
  };
}
