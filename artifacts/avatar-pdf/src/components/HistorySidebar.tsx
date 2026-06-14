import { useListExplanations, useDeleteExplanation, getListExplanationsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { format } from "date-fns";
import { Trash2 } from "lucide-react";

export function HistorySidebar() {
  const { data: explanations, isLoading } = useListExplanations();
  const deleteExplanation = useDeleteExplanation();
  const queryClient = useQueryClient();

  const handleDelete = (id: number) => {
    deleteExplanation.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListExplanationsQueryKey() });
      }
    });
  };

  return (
    <div className="w-[400px] h-full flex flex-col border-l border-border bg-sidebar text-sidebar-foreground">
      <div className="p-4 border-b border-border">
        <h2 className="text-xl font-mono text-primary uppercase tracking-widest glow-text">Transmission Log</h2>
        <p className="text-xs text-muted-foreground mt-1">Archived AI Intel</p>
      </div>
      
      <ScrollArea className="flex-1 p-4">
        {isLoading ? (
          <div className="space-y-4 animate-pulse">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-32 bg-muted/20 rounded-md border border-border/50" />
            ))}
          </div>
        ) : explanations?.length === 0 ? (
          <div className="text-center text-muted-foreground p-8 font-mono text-sm">
            [ LOG EMPTY ]<br/>Awaiting scan sequence.
          </div>
        ) : (
          <div className="space-y-6">
            {explanations?.map((exp) => (
              <div key={exp.id} className="relative group border border-border bg-card/50 p-4 rounded-md shadow-sm hover:border-primary/50 transition-colors">
                <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    onClick={() => handleDelete(exp.id)}
                    data-testid={`delete-explanation-${exp.id}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <div className="text-xs text-primary font-mono mb-2">
                  TARGET_REF: {exp.pdfTitle || "UNKNOWN_DOC"}
                  <span className="block text-muted-foreground">{format(new Date(exp.createdAt), "HH:mm:ss - MMM dd, yyyy")}</span>
                </div>
                <div className="text-sm italic border-l-2 border-primary/30 pl-3 py-1 mb-3 text-foreground/80">
                  "{exp.selectedText}"
                </div>
                <div className="text-sm font-sans text-foreground leading-relaxed">
                  <span className="text-primary font-mono text-xs mr-2">[{exp.avatarType.toUpperCase()}_SYS]:</span>
                  {exp.explanation}
                </div>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
