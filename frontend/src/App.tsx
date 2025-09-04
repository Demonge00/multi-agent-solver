import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { CheckCircle, Play, Sparkles } from "lucide-react";
import { useTaskManager } from "./hooks/useTaskManaget";

export default function App() {
  const { input, setInput, events, createTask, isSubmitting } =
    useTaskManager();

  return (
    <div className="h-screen flex items-center justify-center  bg-slate-50 overflow-auto">
      <div className="min-w-screen p-4 md:p-8 h-full">
        <div className="mx-auto max-w-4xl space-y-8">
          {/* Header */}
          <div className="text-center space-y-4">
            <div className="flex items-center justify-center gap-2">
              <Sparkles className="h-8 w-8 text-emerald-600" />
              <h1 className="text-3xl font-bold text-slate-900">
                Business AI Agent
              </h1>
            </div>
            <p className="text-slate-600 text-lg">
              Submit your requests and track progress in real-time
            </p>
          </div>

          {/* Request Submission Form */}
          <Card className="bg-white border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-slate-900">
                <Play className="h-5 w-5 text-emerald-600" />
                Submit New Request
              </CardTitle>
              <CardDescription className="text-slate-600">
                Describe your request and let our AI agent handle the rest
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={createTask} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="request" className="text-slate-700">
                    Your Request
                  </Label>
                  <Input
                    id="request"
                    placeholder="e.g., Analyze market trends for Q4 strategy and provide actionable insights..."
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    className="bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:ring-emerald-500"
                  />
                </div>
                <Button
                  type="submit"
                  disabled={isSubmitting || !events}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white border-0"
                >
                  {isSubmitting ? "Submitting..." : "Submit Request"}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Requests List */}
          <div className="space-y-6">
            {events.length === 0 ? (
              <Card className="bg-white border-slate-200 shadow-sm">
                <CardContent className="py-12 text-center">
                  <Sparkles className="h-12 w-12 text-slate-400 mx-auto mb-4" />
                  <p className="text-slate-600">
                    No requests yet. Submit your first request above!
                  </p>
                </CardContent>
              </Card>
            ) : (
              events.map((request) => (
                <Card
                  key={request.taskId}
                  className="bg-white border-slate-200 shadow-sm"
                >
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="space-y-1">
                        <CardTitle className="text-slate-900">
                          {request.subtaskId}
                        </CardTitle>
                        <CardDescription className="text-sm text-slate-500">
                          {request.type} Task - ID: {request.taskId}
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {/* Progress Section */}
                    {/* <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-slate-700">
                          Progress
                        </span>
                        <span className="text-sm text-slate-500">
                          {request.progress}%
                        </span>
                      </div>

                      <Progress
                        value={request.progress}
                        className="h-2 bg-slate-200 [&>div]:bg-emerald-600"
                      />

                      {/* Progress Steps 
                      <div className="grid grid-cols-4 gap-2">
                        {progressSteps.map((step, index) => {
                      
                          const isActive = index <= currentStep;
                          const isCompleted =
                            index < currentStep ||
                            request.type === "completed";

                          return (
                            <div
                              key={step.label}
                              className={`flex flex-col items-center space-y-2 p-2 rounded-lg transition-colors ${
                                isActive
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "text-slate-400"
                              }`}
                            >
                              <step.icon
                                className={`h-4 w-4 ${
                                  isCompleted
                                    ? "text-green-600"
                                    : isActive
                                    ? "text-emerald-600"
                                    : "text-slate-400"
                                }`}
                              />
                              <span className="text-xs text-center font-medium">
                                {step.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div> */}

                    {/* Result Display */}
                    {request.type && (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          <CheckCircle className="h-5 w-5 text-green-600" />
                          <span className="font-medium text-slate-900">
                            Result
                          </span>
                        </div>
                        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                          <p className="text-slate-800 leading-relaxed">
                            {request.output.text}
                          </p>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
