import {
  ASTNode,
  FragmentDefinitionNode,
  GraphQLError,
  Kind,
  OperationDefinitionNode,
  SelectionSetNode,
  ValidationContext,
  ValidationRule,
} from 'graphql';

export function createDepthLimitRule(maxDepth: number): ValidationRule {
  return (context: ValidationContext) => {
    const fragments = new Map<string, FragmentDefinitionNode>();
    const definitions = context.getDocument().definitions;

    for (const def of definitions) {
      if (def.kind === Kind.FRAGMENT_DEFINITION) {
        fragments.set(def.name.value, def);
      }
    }

    function measureDepth(
      selectionSet: SelectionSetNode | undefined,
      currentDepth: number,
      visitedFragments: Set<string>,
    ): number {
      if (!selectionSet) {
        return currentDepth;
      }

      let deepest = currentDepth;
      for (const selection of selectionSet.selections) {
        if (selection.kind === Kind.FIELD) {
          if (selection.name.value.startsWith('__')) {
            continue;
          }
          const nextDepth = selection.selectionSet
            ? measureDepth(selection.selectionSet, currentDepth + 1, visitedFragments)
            : currentDepth + 1;
          if (nextDepth > deepest) {
            deepest = nextDepth;
          }
        } else if (selection.kind === Kind.INLINE_FRAGMENT) {
          const nextDepth = measureDepth(
            selection.selectionSet,
            currentDepth,
            visitedFragments,
          );
          if (nextDepth > deepest) {
            deepest = nextDepth;
          }
        } else if (selection.kind === Kind.FRAGMENT_SPREAD) {
          const fragName = selection.name.value;
          if (visitedFragments.has(fragName)) {
            continue;
          }
          const frag = fragments.get(fragName);
          if (frag) {
            const nextVisited = new Set(visitedFragments);
            nextVisited.add(fragName);
            const nextDepth = measureDepth(
              frag.selectionSet,
              currentDepth,
              nextVisited,
            );
            if (nextDepth > deepest) {
              deepest = nextDepth;
            }
          }
        }
      }

      return deepest;
    }

    return {
      OperationDefinition(node: OperationDefinitionNode) {
        const depth = measureDepth(node.selectionSet, 0, new Set());
        if (depth > maxDepth) {
          context.reportError(
            new GraphQLError(
              `Глубина GraphQL-запроса (${depth}) превышает максимально допустимую (${maxDepth})`,
              {
                nodes: [node as ASTNode],
                extensions: {
                  code: 'GRAPHQL_DEPTH_LIMIT_EXCEEDED',
                  maxDepth,
                  actualDepth: depth,
                },
              },
            ),
          );
        }
      },
    };
  };
}
